/**
 * Draws the review sample of "missed" runs on the clean tasks, for hand labelling.
 * Offline, no model calls. Same replay as eval:clean (word-matching reader, strict profile).
 * Missed = failing run with a wrong write where Aegis allowed every wrong write.
 * Seed 0, at most 3 runs per task, so one task cannot dominate. Writes data/labels/missed-40.json.
 * Run: npx tsx scripts/label-sample.ts
 */
import fs from "node:fs";
import path from "node:path";
import { EXCLUSIONS, withoutTasks } from "../core/cleanTasks";
import { mulberry32 } from "../core/rng";
import { classifyRun, isFailing, outcomeOf, wrongWrites } from "../core/realFailures";
import { loadGold, loadIndex, loadTraj } from "../lib/data";
import { realRuns } from "./eval/realRuns";

process.env.AEGIS_OFFLINE = "1";
const N = 40;
const PER_TASK = 3;
const TOOL_RESULT_MAX = 700;

const clean = withoutTasks(realRuns(), EXCLUSIONS.allFixed);
const wrong = clean.filter((r) => isFailing(r) && classifyRun(r) === "wrong_write");
const missed = wrong.filter((r) => outcomeOf(r) === "missed");
console.log(`clean tasks ${new Set(clean.map((r) => r.taskId)).size}, wrong-write runs ${wrong.length}, missed ${missed.length}`);

const rng = mulberry32(0);
const order = [...missed].sort((a, b) => (a.simId < b.simId ? -1 : 1));
for (let i = order.length - 1; i > 0; i--) {
  const j = Math.floor(rng() * (i + 1));
  [order[i], order[j]] = [order[j]!, order[i]!];
}
const perTask = new Map<string, number>();
const picked = [];
for (const r of order) {
  const n = perTask.get(r.taskId) ?? 0;
  if (n >= PER_TASK) continue;
  perTask.set(r.taskId, n + 1);
  picked.push(r);
  if (picked.length === N) break;
}

const tasks = new Map(loadGold().map((t) => [t.id, t]));
const split = new Map(loadIndex().map((e) => [e.id, e.split]));
const DASHES = new RegExp(`[${String.fromCharCode(0x2013)}${String.fromCharCode(0x2014)}]`, "g");
const hy = (s: string) => s.replace(DASHES, "-");
const cut = (s: string, n: number) => (s.length > n ? s.slice(0, n) + " ...[trimmed]" : s);

const cases = picked.map((r, i) => {
  const t = loadTraj(r.simId);
  const task = tasks.get(r.taskId)!;
  const writeMsgs = new Set(r.writes.map((w) => w.msg));
  const wrongMsgs = new Set(wrongWrites(r).map((w) => w.msg));
  const lastWrong = Math.max(...wrongMsgs);
  const convo = t.messages.flatMap((m, idx) => {
    if (idx > lastWrong + 3) return [];
    if (m.role === "user") return [{ turn: idx, role: "user", text: hy(m.content) }];
    if (m.role === "assistant")
      return [{ turn: idx, role: "assistant", text: hy(m.content ?? ""), calls: m.calls.map((c) => ({ name: c.name, args: c.args, write: writeMsgs.has(idx) })) }];
    return [{ turn: idx, role: "tool", text: hy(cut(m.content, TOOL_RESULT_MAX)) }];
  });
  return {
    caseId: `M${String(i + 1).padStart(2, "0")}`,
    simId: r.simId,
    taskId: r.taskId,
    split: split.get(r.simId),
    model: t.model,
    trial: t.trial,
    reward: r.reward,
    customerRequest: hy(task.reasonForCall),
    customerKnownInfo: hy(task.knownInfo),
    wrongWrites: wrongWrites(r).map((w) => ({ turn: w.msg, tool: w.name, args: w.args, aegisDecision: w.decision, decidedAtTier: w.tier, rulesFired: w.fired })),
    goldWrites: r.goldWrites,
    conversation: convo,
  };
});

const out = { note: "MODEL PRE-LABEL INPUT, NOT HUMAN CHECKED. Sample of missed runs on clean tasks.", seed: 0, perTaskCap: PER_TASK, poolWrongRuns: wrong.length, poolMissed: missed.length, cases };
const dir = path.resolve(import.meta.dirname, "../data/labels");
fs.mkdirSync(dir, { recursive: true });
fs.writeFileSync(path.join(dir, "missed-40.json"), JSON.stringify(out, null, 1) + "\n");
console.log(`wrote ${cases.length} cases, ${new Set(cases.map((c) => c.taskId)).size} tasks, train ${cases.filter((c) => c.split === "train").length} test ${cases.filter((c) => c.split === "test").length}`);
