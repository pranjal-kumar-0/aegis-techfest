/**
 * Export blind review cases for hand adjudication of the real-failure replay.
 * "Wrong" in eval:real only means "differs from gold". This writes one markdown file per run so a
 * reviewer can judge each write against the conversation and the customer's own instructions,
 * without seeing what Aegis decided. Aegis decisions go to a separate key file.
 *
 * Cases:
 *   W-*  every failing run with at least one accepted write that is not a gold write (all of them)
 *   P-*  a seeded sample of passing runs, mixed flagged and unflagged so the reviewer cannot tell
 *
 * Run: npx tsx scripts/adjudicate-export.ts
 * Writes data/labels/adjudication/{cases/*.md, manifest.json, key.json}
 */
import fs from "node:fs";
import path from "node:path";
import { classifyRun, executed, isFailing, wrongWrites, type RunInput } from "../core/realFailures";
import { mulberry32 } from "../core/rng";
import { loadGold, loadTraj } from "../lib/data";
import { realRuns } from "./eval/realRuns";
import { isWriteTool, type Message } from "../core/types";

const TAU2 = process.env.TAU2_DIR ?? path.resolve(import.meta.dirname, "../../../vendor/tau2-bench");
const OUT = path.resolve(import.meta.dirname, "../data/labels/adjudication");
const PASS_FLAGGED = 80;
const PASS_CLEAN = 40;

type RawTask = { id: string; user_scenario: { instructions: Record<string, string | null> } };
const rawTasks = new Map(
  (JSON.parse(fs.readFileSync(path.join(TAU2, "data/tau2/domains/retail/tasks.json"), "utf8")) as RawTask[]).map((t) => [t.id, t]),
);
const gold = new Map(loadGold().map((t) => [t.id, t]));

function shuffle<T>(xs: T[], seed: number): T[] {
  const rng = mulberry32(seed);
  const a = [...xs];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [a[i], a[j]] = [a[j]!, a[i]!];
  }
  return a;
}

const clip = (s: string, n: number) => (s.length > n ? `${s.slice(0, n)} ...[cut]` : s);
const j = (v: unknown) => JSON.stringify(v);

/** The conversation as plain text. Target writes are marked [T1], [T2] and so on. */
function render(messages: Message[], targets: Map<number, string>): string {
  const results = new Map<string, Extract<Message, { role: "tool" }>>();
  for (const m of messages) if (m.role === "tool") results.set(m.callId, m);
  const lines: string[] = [];
  messages.forEach((m, i) => {
    if (m.role === "user") lines.push(`[${i}] CUSTOMER: ${m.content}`);
    else if (m.role === "assistant") {
      if (m.content) lines.push(`[${i}] AGENT: ${m.content}`);
      for (const c of m.calls) {
        const tag = targets.get(i) && isWriteTool(c.name) ? ` <<< ${targets.get(i)}` : "";
        const r = results.get(c.id);
        const res = r ? `${r.error ? "ERROR " : ""}${clip(r.content, isWriteTool(c.name) ? 600 : 450)}` : "(no result)";
        lines.push(`[${i}] AGENT CALLS ${c.name} ${j(c.args)}${tag}\n      -> ${res}`);
      }
    }
  });
  return lines.join("\n");
}

function header(r: RunInput): string {
  const t = rawTasks.get(r.taskId)?.user_scenario.instructions ?? {};
  return [
    `Task ${r.taskId}, agent model ${r.model}.`,
    "",
    "## Customer's hidden instructions (the simulated customer was told this; the agent never saw it)",
    `- reason_for_call: ${t.reason_for_call ?? ""}`,
    `- known_info: ${t.known_info ?? ""}`,
    `- unknown_info: ${t.unknown_info ?? ""}`,
    t.task_instructions && t.task_instructions !== "." ? `- task_instructions: ${t.task_instructions}` : "",
    "",
    "## Benchmark expected writes (gold, may be wrong)",
    ...(r.goldWrites.length ? r.goldWrites.map((g) => `- ${g.name} ${j(g.args)}`) : ["- (none)"]),
  ]
    .filter((x) => x !== "")
    .join("\n");
}

const runs = realRuns();
// Replace the case files only. labels/, batches/ and recon/ hold review work and are never deleted here.
fs.rmSync(path.join(OUT, "cases"), { recursive: true, force: true });
fs.mkdirSync(path.join(OUT, "cases"), { recursive: true });

type ManifestCase = { case: string; kind: "W" | "P"; simId: string; taskId: string; split: string; targets: { tag: string; msg: number; name: string; args: Record<string, unknown> }[] };
const manifest: ManifestCase[] = [];
const key: Record<string, { tag: string; decision: string; tier: number; fired: string[] }[]> = {};

function emit(kind: "W" | "P", r: RunInput, n: number) {
  const id = `${kind}-${String(n).padStart(3, "0")}`;
  const rows = kind === "W" ? wrongWrites(r) : executed(r);
  const targets = new Map<number, string>();
  rows.forEach((w, i) => targets.set(w.msg, `T${i + 1}`));
  const traj = loadTraj(r.simId);
  const ask =
    kind === "W"
      ? "Each write marked <<< T1, T2 ... ran and differs from gold. Label each one."
      : "Each write marked <<< T1, T2 ... ran and matches gold. The run passed. Label each one.";
  const body = [`# Case ${id}`, "", header(r), "", `## Targets`, ask, ...rows.map((w, i) => `- T${i + 1} at [${w.msg}]: ${w.name} ${j(w.args)}`), "", "## Conversation", render(traj.messages, targets), ""].join("\n");
  fs.writeFileSync(path.join(OUT, "cases", `${id}.md`), body);
  manifest.push({ case: id, kind, simId: r.simId, taskId: r.taskId, split: gold.get(r.taskId)?.split ?? "?", targets: rows.map((w, i) => ({ tag: `T${i + 1}`, msg: w.msg, name: w.name, args: w.args })) });
  key[id] = rows.map((w, i) => ({ tag: `T${i + 1}`, decision: w.decision, tier: w.tier, fired: w.fired }));
}

const wrong = shuffle(runs.filter((r) => isFailing(r) && classifyRun(r) === "wrong_write"), 11);
wrong.forEach((r, i) => emit("W", r, i + 1));

const passing = runs.filter((r) => !isFailing(r) && executed(r).length > 0);
const flagged = shuffle(passing.filter((r) => executed(r).some((w) => w.decision !== "ALLOW")), 12).slice(0, PASS_FLAGGED);
const clean = shuffle(passing.filter((r) => executed(r).every((w) => w.decision === "ALLOW")), 13).slice(0, PASS_CLEAN);
shuffle([...flagged, ...clean], 14).forEach((r, i) => emit("P", r, i + 1));

fs.writeFileSync(path.join(OUT, "manifest.json"), JSON.stringify({ note: "Blind review cases. Aegis decisions are in key.json; reviewers must not read it.", passFlaggedSample: PASS_FLAGGED, passCleanSample: PASS_CLEAN, passingPool: { flagged: passing.filter((r) => executed(r).some((w) => w.decision !== "ALLOW")).length, clean: passing.filter((r) => executed(r).every((w) => w.decision === "ALLOW")).length }, cases: manifest }, null, 1));
fs.writeFileSync(path.join(OUT, "key.json"), JSON.stringify(key, null, 1));
console.log(`W cases ${wrong.length}, P cases ${flagged.length + clean.length}`);
