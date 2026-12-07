/**
 * Draft one rule per clause with a language model, three runs, keep the majority.
 * The model only fills a closed template over the vocabulary. Whatever it returns is untrusted
 * until the gates in gates.ts accept it. The completer is injected so tests run on fake outputs.
 */
import { createHash } from "node:crypto";
import type { Clause } from "./clauses";
import { FACTS, OPERATORS, TOOL_ARGS, VOCABULARY_HASH } from "./vocabulary";

export const DRAFT_PROMPT_VERSION = "policy-draft-v1";
export const RUNS = 3;

export type Complete = (req: { system: string; user: string; promptVersion: string }) => Promise<{ text: string }>;

type Run = { outcome: "rule"; key: string; raw: Record<string, unknown> } | { outcome: "no_rule"; reason: string } | { outcome: "invalid"; reason: string };

export type DraftRecord = {
  clauseId: string;
  /** hash of clause text, prompt version and vocabulary: a draft is stale when it differs */
  key: string;
  status: "rule" | "no_rule" | "unstable";
  /** model that wrote the runs; a snapshot may mix models when a daily quota ran out */
  model?: string;
  /** the winning rule exactly as the model wrote it, with id and clauseId set by code */
  rule?: Record<string, unknown>;
  reason?: string;
  /** how many of the runs landed on each outcome, and how many agreed with the winner */
  votes: { rule: number; no_rule: number; invalid: number; agree: number };
};

export const draftKey = (clause: Pick<Clause, "text">) =>
  createHash("sha256").update(JSON.stringify([clause.text, DRAFT_PROMPT_VERSION, VOCABULARY_HASH])).digest("hex").slice(0, 16);

/** Fact lines start at a different place on each run, so the three runs are not the same prompt. */
export function systemPrompt(run: number): string {
  const rot = (xs: string[]) => xs.slice(run % xs.length).concat(xs.slice(0, run % xs.length));
  const facts = rot(
    FACTS.map((f) => `- ${f.id} (${f.type}${f.values ? `: ${f.values.map((v) => `"${v}"`).join(", ")}` : ""}): ${f.description}${f.needs.length ? ` Needs args: ${f.needs.join(", ")}.` : ""}`),
  );
  const tools = Object.entries(TOOL_ARGS).map(([t, a]) => `- ${t}(${a.join(", ")})`);
  return `You turn ONE sentence of a retail customer-service policy into ONE rule that checks a write tool call before it runs, or you say no rule can be written.
A rule FIRES when its conditions are true. A firing rule means the call breaks the sentence. So write the conditions for the violation, not for the good case.

Write tools and their arguments:
${tools.join("\n")}

Facts you may use (nothing else exists):
${facts.join("\n")}

Operators: ${OPERATORS.map((o) => o.id).join(", ")}. in and notIn take a list. Number operators only work on number facts.

Output JSON only, one of:
{"no_rule":true,"reason":"<one short sentence>"}
{"tool":"<tool name or list of tool names>","conditions":{"all":[{"fact":"<fact id>","operator":"<operator>","value":<value>}]},"severity":"BLOCK|ASK|WARN","message":"<what the agent should know, one short sentence>"}
conditions may use "all" or "any" and may nest. A fact may only be used if every named tool has the arguments it needs.
BLOCK: the sentence forbids the call. ASK: the customer must confirm first. WARN: advice only.
Use no_rule when the sentence is about wording, tone, transfers, the order of messages, what the agent says, data definitions, or anything the facts above cannot see. Do not stretch a fact to fit. When unsure, use no_rule.`;
}

/** Same rule written in a different order is the same rule. Arrays are sets here, so sort them. */
export function canon(v: unknown): unknown {
  if (Array.isArray(v)) return v.map(canon).sort((a, b) => JSON.stringify(a).localeCompare(JSON.stringify(b)));
  if (v && typeof v === "object") return Object.fromEntries(Object.entries(v).sort(([a], [b]) => a.localeCompare(b)).map(([k, x]) => [k, canon(x)]));
  return typeof v === "string" ? v.trim() : v;
}

/** Identity of a drafted rule for voting: tool, severity and conditions. Wording of the message does not count. */
export const ruleKey = (raw: Record<string, unknown>): string => JSON.stringify(canon({ tool: raw.tool, severity: raw.severity, conditions: raw.conditions }));

export function parseRun(text: string): Run {
  const body = text.replace(/^\s*```(?:json)?\s*|\s*```\s*$/g, "").trim();
  let j: unknown;
  try {
    j = JSON.parse(body);
  } catch {
    return { outcome: "invalid", reason: "not JSON" };
  }
  if (!j || typeof j !== "object" || Array.isArray(j)) return { outcome: "invalid", reason: "not an object" };
  const o = j as Record<string, unknown>;
  if (o.no_rule) return { outcome: "no_rule", reason: typeof o.reason === "string" && o.reason.trim() ? o.reason.trim() : "no reason given" };
  return { outcome: "rule", key: ruleKey(o), raw: o };
}

/** Majority of the runs (more than half). Without one the clause is marked unstable. */
export function vote(clause: Clause, runs: Run[]): DraftRecord {
  const groups = new Map<string, Run[]>();
  for (const r of runs) {
    const k = r.outcome === "rule" ? r.key : r.outcome;
    groups.set(k, [...(groups.get(k) ?? []), r]);
  }
  const count = (o: Run["outcome"]) => runs.filter((r) => r.outcome === o).length;
  const [, top] = [...groups].sort((a, b) => b[1].length - a[1].length)[0] ?? ["", []];
  const base = { clauseId: clause.id, key: draftKey(clause) };
  const votes = { rule: count("rule"), no_rule: count("no_rule"), invalid: count("invalid"), agree: top.length };
  const win = top[0];
  if (!win || top.length * 2 <= runs.length || win.outcome === "invalid") {
    const why = win?.outcome === "invalid" && top.length * 2 > runs.length ? "most runs returned unusable output" : `runs disagreed (${votes.rule} rule, ${votes.no_rule} no rule, ${votes.invalid} unusable)`;
    return { ...base, status: "unstable", reason: why, votes };
  }
  if (win.outcome === "no_rule") return { ...base, status: "no_rule", reason: win.reason, votes };
  return { ...base, status: "rule", rule: { ...win.raw, id: `rule-${clause.id}`, clauseId: clause.id }, votes };
}

export async function draftClause(clause: Clause, complete: Complete, onFail?: (e: unknown) => void): Promise<DraftRecord | null> {
  const runs: Run[] = [];
  for (let i = 0; i < RUNS; i++) {
    try {
      const r = await complete({ system: systemPrompt(i), user: `Policy sentence (section "${clause.section}"):\n${clause.text}`, promptVersion: DRAFT_PROMPT_VERSION });
      runs.push(parseRun(r.text));
    } catch (e) {
      onFail?.(e);
      return null;
    }
  }
  return vote(clause, runs);
}

export type DraftProgress = { done: number; total: number; skipped: number; stoppedEarly: boolean };

/**
 * Draft every clause that has no current draft. Resumable: `existing` drafts with a matching key
 * are kept, `save` is called after each clause. Stops after 3 failed calls in a row.
 */
export async function draftAll(
  clauses: Clause[],
  existing: DraftRecord[],
  complete: Complete,
  save: (drafts: DraftRecord[]) => void,
  opts: { limit?: number; maxFailures?: number; model?: string; onError?: (e: unknown) => void; onClause?: (c: Clause, d: DraftRecord) => void } = {},
): Promise<{ drafts: DraftRecord[]; progress: DraftProgress }> {
  const keep = new Map(existing.filter((d) => clauses.some((c) => c.id === d.clauseId && draftKey(c) === d.key)).map((d) => [d.clauseId, d]));
  const todo = clauses.filter((c) => !keep.has(c.id)).slice(0, opts.limit ?? Infinity);
  let failures = 0;
  let done = 0;
  for (const c of todo) {
    const d = await draftClause(c, complete, (e) => (failures++, opts.onError?.(e)));
    if (!d) {
      if (failures >= (opts.maxFailures ?? 3)) break;
      continue;
    }
    failures = 0;
    keep.set(c.id, opts.model ? { ...d, model: opts.model } : d);
    done++;
    save(clauses.flatMap((x) => keep.get(x.id) ?? []));
    opts.onClause?.(c, d);
  }
  const drafts = clauses.flatMap((x) => keep.get(x.id) ?? []);
  return { drafts, progress: { done, total: clauses.length, skipped: clauses.length - todo.length, stoppedEarly: failures >= (opts.maxFailures ?? 3) } };
}
