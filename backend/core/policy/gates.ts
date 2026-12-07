/**
 * Static gates over a drafted rule. No model. They check structure only: the rule is well formed,
 * uses only known tools, facts and operators, and cannot contradict itself. They cannot check that
 * a rule means what its sentence says. Only a human reading both can.
 */
import { z } from "zod";
import {
  FACT_BY_ID,
  OPERATOR_BY_ID,
  TOOL_ARGS,
  isTool,
  type FactDef,
} from "./vocabulary";
import { childrenOf, isLeaf, toolsOf, type Flag, type GateResult, type Group, type Leaf, type Node, type PolicyRule, type Rejection } from "./types";

const prim = z.union([z.string(), z.number(), z.boolean()]);
const leaf = z.object({ fact: z.string(), operator: z.string(), value: z.union([prim, z.array(prim)]) }).strict();
const node: z.ZodType<Node> = z.lazy(() => z.union([leaf, group]));
const group: z.ZodType<Group> = z.union([z.object({ all: z.array(node) }).strict(), z.object({ any: z.array(node) }).strict()]);

export const RuleSchema = z
  .object({
    id: z.string().min(1),
    tool: z.union([z.string(), z.array(z.string()).min(1)]),
    conditions: group,
    severity: z.enum(["BLOCK", "ASK", "WARN"]),
    message: z.string().min(1).max(300),
    clauseId: z.string().min(1),
  })
  .strict();

const WILDCARD = /^(\*|any|all|every|.*\*.*)$/i;

export function leaves(n: Node): Leaf[] {
  return isLeaf(n) ? [n] : childrenOf(n).flatMap(leaves);
}

const show = (v: unknown) => JSON.stringify(v);

function checkLeaf(l: Leaf, tools: string[], out: Rejection[]) {
  const fact = FACT_BY_ID.get(l.fact);
  if (!fact) return void out.push({ code: "unknown_fact", detail: `unknown fact "${l.fact}"` });
  const op = OPERATOR_BY_ID.get(l.operator);
  if (!op) out.push({ code: "unknown_operator", detail: `unknown operator "${l.operator}"` });
  else if (!op.types.includes(fact.type)) out.push({ code: "unknown_operator", detail: `operator ${op.id} cannot compare the ${fact.type} fact ${fact.id}` });
  for (const t of tools) {
    if (!isTool(t)) continue;
    const lack = fact.needs.filter((a) => !TOOL_ARGS[t].includes(a));
    if (lack.length) out.push({ code: "missing_argument", detail: `${fact.id} reads ${lack.join(", ")}, which ${t} does not take` });
  }
  const vals = Array.isArray(l.value) ? l.value : [l.value];
  if (op && !!op.list !== Array.isArray(l.value)) out.push({ code: "bad_value", detail: `${op.id} ${op.list ? "needs a list" : "needs a single value"}` });
  for (const v of vals) {
    if (typeof v !== fact.type) out.push({ code: "bad_value", detail: `${show(v)} is not a ${fact.type} for ${fact.id}` });
    else if (fact.values && !fact.values.includes(v as string)) out.push({ code: "bad_value", detail: `${show(v)} is not a known value of ${fact.id}` });
  }
}

/** Needs the order to be in a state that only this tool creates: the tool could never run. */
function selfDefeating(r: PolicyRule): Rejection[] {
  if (r.severity === "WARN") return [];
  const root = r.conditions;
  const direct = "all" in root ? root.all : root.any;
  const out: Rejection[] = [];
  for (const n of direct) {
    if (!isLeaf(n) || n.fact !== "order.status") continue;
    const fact = FACT_BY_ID.get(n.fact) as FactDef;
    const needed = n.operator === "notEqual" ? [n.value] : n.operator === "notIn" && Array.isArray(n.value) ? n.value : null;
    if (!needed) continue;
    for (const t of toolsOf(r)) {
      const only = needed.every((v) => typeof v === "string" && fact.producedBy?.[v]?.includes(t as never));
      if (only) out.push({ code: "self_defeating", detail: `fires unless order.status is ${needed.map(show).join(" or ")}, a state only ${t} creates, so ${t} could never run` });
    }
  }
  return out;
}

type Interval = { eq?: unknown; ne: unknown[]; lo: number; hi: number };

/** Leaves joined by "all" that cannot hold together, such as status equal A and status equal B. */
function unsatisfiable(n: Node): string | null {
  if (isLeaf(n)) return null;
  const kids = childrenOf(n);
  for (const k of kids) {
    const inner = unsatisfiable(k);
    if (inner && "all" in n) return inner;
  }
  if ("any" in n) return kids.length && kids.every((k) => unsatisfiable(k)) ? "every branch of an any can never hold" : null;
  const by = new Map<string, Interval>();
  for (const k of kids) {
    if (!isLeaf(k) || Array.isArray(k.value)) continue;
    const s = by.get(k.fact) ?? { ne: [], lo: -Infinity, hi: Infinity };
    by.set(k.fact, s);
    const v = k.value;
    if (k.operator === "equal") {
      if (s.eq !== undefined && s.eq !== v) return `${k.fact} cannot equal both ${show(s.eq)} and ${show(v)}`;
      s.eq = v;
    } else if (k.operator === "notEqual") s.ne.push(v);
    else if (typeof v === "number") {
      if (k.operator === "greaterThan" || k.operator === "greaterThanInclusive") s.lo = Math.max(s.lo, k.operator === "greaterThan" ? v + 1e-9 : v);
      if (k.operator === "lessThan" || k.operator === "lessThanInclusive") s.hi = Math.min(s.hi, k.operator === "lessThan" ? v - 1e-9 : v);
    }
  }
  for (const [fact, s] of by) {
    if (s.eq !== undefined && s.ne.includes(s.eq)) return `${fact} cannot both equal and differ from ${show(s.eq)}`;
    if (s.lo > s.hi) return `${fact} has an empty numeric range`;
    if (typeof s.eq === "number" && (s.eq < s.lo || s.eq > s.hi)) return `${fact} equals a number outside its own range`;
  }
  return null;
}

/** Validate one drafted rule, as the model wrote it. Collects every reason, not just the first. */
export function gateRule(raw: unknown): GateResult {
  const parsed = RuleSchema.safeParse(raw);
  if (!parsed.success) {
    return { status: "reject", reasons: parsed.error.issues.slice(0, 4).map((i) => ({ code: "schema", detail: `${i.path.join(".") || "rule"}: ${i.message}` })) };
  }
  const rule = parsed.data;
  const reasons: Rejection[] = [];
  const tools = toolsOf(rule);

  for (const t of tools) {
    if (WILDCARD.test(t.trim())) reasons.push({ code: "unscoped", detail: `tool "${t}" is a wildcard; name the tools` });
    else if (!isTool(t)) reasons.push({ code: "unknown_tool", detail: `unknown tool "${t}"` });
  }
  if (!leaves(rule.conditions).length) reasons.push({ code: "unscoped", detail: "no conditions, so the rule would fire on every call to its tool" });
  const dup = tools.length !== new Set(tools).size;
  if (dup) reasons.push({ code: "schema", detail: "tool list repeats a tool" });

  const found: Rejection[] = [];
  for (const l of leaves(rule.conditions)) checkLeaf(l, tools, found);
  const seen = new Set<string>();
  for (const r of found) if (!seen.has(r.detail)) (seen.add(r.detail), reasons.push(r));

  for (const m of rule.message.matchAll(/\{([^}]+)\}/g)) {
    if (!FACT_BY_ID.has(m[1]!)) reasons.push({ code: "unknown_fact", detail: `message placeholder {${m[1]}} is not a fact` });
  }
  if (!reasons.length) {
    reasons.push(...selfDefeating(rule));
    const why = unsatisfiable(rule.conditions);
    if (why) reasons.push({ code: "unsatisfiable", detail: why });
  }
  return reasons.length ? { status: "reject", reasons } : { status: "pass", rule, flags: [] };
}

const sig = (r: PolicyRule) => JSON.stringify(r.conditions);

/**
 * Flag pairs of rules that overlap on a tool and disagree: same conditions with different
 * severity, or one condition and its opposite, both BLOCK (together they refuse every call).
 */
export function flagContradictions(results: GateResult[]): GateResult[] {
  const ok = results.flatMap((r) => (r.status === "reject" ? [] : [r.rule]));
  const flags = new Map<string, Flag[]>();
  const add = (a: PolicyRule, b: PolicyRule, detail: string) => {
    flags.set(a.id, [...(flags.get(a.id) ?? []), { code: "contradiction", detail, withRule: b.id }]);
    flags.set(b.id, [...(flags.get(b.id) ?? []), { code: "contradiction", detail, withRule: a.id }]);
  };
  for (let i = 0; i < ok.length; i++) {
    for (let j = i + 1; j < ok.length; j++) {
      const a = ok[i]!;
      const b = ok[j]!;
      const shared = toolsOf(a).filter((t) => toolsOf(b).includes(t));
      if (!shared.length) continue;
      if (sig(a) === sig(b) && a.severity !== b.severity) add(a, b, `same conditions on ${shared.join(", ")}, but ${a.severity} versus ${b.severity}`);
      const la = leaves(a.conditions);
      const lb = leaves(b.conditions);
      if (la.length === 1 && lb.length === 1 && a.severity === "BLOCK" && b.severity === "BLOCK") {
        const x = la[0]!;
        const y = lb[0]!;
        const opposite = x.fact === y.fact && !Array.isArray(x.value) && x.value === y.value && ((x.operator === "equal" && y.operator === "notEqual") || (x.operator === "notEqual" && y.operator === "equal"));
        if (opposite) add(a, b, `${x.fact} ${x.operator} and ${y.operator} ${show(x.value)} are both BLOCK on ${shared.join(", ")}: every call is refused`);
      }
    }
  }
  return results.map((r) => (r.status === "reject" || !flags.has(r.rule.id) ? r : { status: "flag", rule: r.rule, flags: flags.get(r.rule.id)! }));
}
