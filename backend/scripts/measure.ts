/**
 * Quick before/after measurement of the replay by split (lexical intent, offline).
 * Default is the TRAIN split only. Test is the frozen holdout: it needs --final.
 * Run: npx tsx scripts/measure.ts [--final]
 */
import { realRuns } from "./eval/realRuns";
import { runsOf, type SplitKey } from "./eval/splits";
import { summarize } from "../core/realFailures";

const final = process.argv.includes("--final");
const splits: SplitKey[] = final ? ["train", "test", "all"] : ["train"];
const runs = realRuns();
const pct = (x: { est: number; lo: number; hi: number }) => `${(100 * x.est).toFixed(1)}% [${(100 * x.lo).toFixed(1)}, ${(100 * x.hi).toFixed(1)}]`;
for (const s of splits) {
  const m = summarize(runsOf(runs, s));
  console.log(`[${s}] wrong-write runs ${m.wrong.n} (rules ${m.wrong.rules}, intent ${m.wrong.intent}, missed ${m.wrong.missed})  recall ${pct(m.caught)}  passing runs flagged ${pct(m.falseFlag.runs)}  passing writes flagged ${pct(m.falseFlag.writes)}`);
}
