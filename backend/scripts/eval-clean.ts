/**
 * Clean-task view and recall at a fixed false-flag rate. Offline: replays from the recorded
 * data, no model calls (lexical intent reader). Writes data/results/real-failures-clean.json.
 * The score is built from per-rule precision on the TRAIN split only (core/rules/tuning.json).
 * Run: npm run eval:clean
 */
import fs from "node:fs";
import path from "node:path";
import { EXCLUSIONS, fixedFprBootstrap, incremental, noisyOr, smoothedPrecision, toScored, withoutTasks, type CleanFile, type Scored } from "../core/cleanTasks";
import { replay } from "../core/replay";
import { RULES } from "../core/rules";
import tuning from "../core/rules/tuning.json";
import { summarize, type RunInput } from "../core/realFailures";
import { loadDb, loadIndex, loadTraj } from "../lib/data";
import { realRuns } from "./eval/realRuns";
import { runsOf } from "./eval/splits";

process.env.AEGIS_OFFLINE = "1";
const RES = 2000;
const base = loadDb();
const stats = tuning.rules as Record<string, { fires: number; onNonGold: number }>;
const prec = new Map(RULES.map((r) => {
  const t = stats[r.id];
  return [r.id, smoothedPrecision(t?.onNonGold ?? 0, t?.fires ?? 0, tuning.baseRate)] as const;
}));

/** Fired rule ids per executed write, keyed "simId:msg". Every rule is run, severity and short-circuit ignored. */
const fired = new Map<string, string[]>();
for (const e of loadIndex()) {
  for (const s of replay(loadTraj(e.id), base, "strict")) {
    if (!s.accepted) continue;
    const ids: string[] = [];
    for (const r of RULES) {
      if (!r.tools.includes(s.ctx.call.name)) continue;
      try {
        const o = r.run(s.ctx);
        if (o && !o.ok) ids.push(r.id);
      } catch { /* a rule that cannot run does not fire */ }
    }
    fired.set(`${e.id}:${s.msg}`, ids);
  }
}

const runs = realRuns();
const scoreFor = (simId: string) => (w: RunInput["writes"][number]) => noisyOr((fired.get(`${simId}:${w.msg}`) ?? []).map((id) => prec.get(id) ?? tuning.baseRate));
const scoredOf = (rs: RunInput[]): Scored => {
  const fail: Scored["fail"] = [], pass: Scored["pass"] = [];
  for (const r of rs) {
    const s = toScored([r], scoreFor(r.simId));
    fail.push(...s.fail);
    pass.push(...s.pass);
  }
  return { fail, pass };
};

const view = (label: string, rs: RunInput[]) => {
  const s = summarize(rs);
  return { label, tasks: new Set(rs.map((r) => r.taskId)).size, wrongRuns: s.wrong.n, caught: s.caught, missed: s.missed, passingFlagged: s.falseFlag.runs };
};
const meta0 = JSON.parse(fs.readFileSync(path.resolve(process.cwd(), "data/compact/meta.json"), "utf8")) as { tau2Commit: string };

const fx = (rs: RunInput[]) => {
  const sc = scoredOf(rs);
  return { fpr05: fixedFprBootstrap(sc, 0.05, RES, 0), fpr10: fixedFprBootstrap(sc, 0.1, RES, 0) };
};

const out: CleanFile = {
  meta: {
    generatedAt: new Date().toISOString(),
    command: "npm run eval:clean",
    tau2Commit: meta0.tau2Commit,
    seed: 0,
    bootstrapResamples: RES,
    numberingConfirmed: true,
    numberingNote:
      "The published fix list (FIXES.md) uses different task numbers than our data, so it is not used. Instead the excluded ids come from diffing our retail tasks.json against the one in amazon-agi/tau2-bench-verified by task id: 28 tasks differ in scenario text and 8 in expected actions (counts match FIXES.md). Tasks 105 and 64 come from sierra-research issue 321. We did not read each change, and Amazon's fixes are themselves not guaranteed correct.",
    excluded: EXCLUSIONS,
    caveat: "Wrong means differs from the benchmark's gold action. Not hand labelled. Lexical intent reader, offline.",
    scoreDescription:
      "Per write: noisy-or of the smoothed train precision of every rule that fires (policy and intent rules, any severity). Per run: highest write score (wrong writes only for failing runs). Precision comes from core/rules/tuning.json, built on the 74 train tasks. Thresholds are set per split from passing-run scores, nothing is tuned on test.",
  },
  views: {
    all: view("All tasks", runs),
    excludeChangedActions: view("Excluding the 8 tasks whose expected actions differ in Amazon's corrected file", withoutTasks(runs, EXCLUSIONS.changedActions)),
    excludeAllFixed: view("Excluding every task that differs in Amazon's corrected file, plus 105 and 64", withoutTasks(runs, EXCLUSIONS.allFixed)),
  },
  incremental: incremental(runs),
  fixedFpr: { train: fx(runsOf(runs, "train")), test: fx(runsOf(runs, "test")), all: fx(runs) },
};

const dir = path.resolve(process.cwd(), "data/results");
fs.writeFileSync(path.join(dir, "real-failures-clean.json"), JSON.stringify(out, null, 2) + "\n");

const pct = (x: { est: number; lo: number; hi: number }) => `${(100 * x.est).toFixed(1)}% [${(100 * x.lo).toFixed(1)}, ${(100 * x.hi).toFixed(1)}]`;
for (const v of Object.values(out.views)) console.log(v.label, `tasks ${v.tasks} wrong ${v.wrongRuns} caught ${pct(v.caught)} missed ${pct(v.missed)} passing flagged ${pct(v.passingFlagged)}`);
console.log("incremental", out.incremental);
for (const [k, v] of Object.entries(out.fixedFpr)) {
  for (const f of [v.fpr05, v.fpr10]) console.log(k, `FPR ${f.target}`, "recall", pct(f.recall), "achieved FPR", f.achievedFpr.toFixed(3), "thr", f.threshold.toFixed(3), `fail ${f.failing} pass ${f.passing}`);
}
