/** One command that produces every number the site and the slides show. Run: npm run eval */
import fs from "node:fs";
import path from "node:path";
import type { ResultsFile, SplitName } from "../core/results";
import { collect } from "./eval/records";
import { realSplit } from "./eval/real";
import { evalSynthetic } from "./eval/synthetic";
import { evalFindings, evalLatency } from "./eval/findings";
import { evalSampled } from "./eval/sampled";

const meta = JSON.parse(fs.readFileSync(path.resolve(process.cwd(), "data/compact/meta.json"), "utf8")) as { tau2Commit: string };

console.log("collecting real calls");
const all = collect();
const accepted = all.filter((r) => r.accepted);

console.log("real splits");
const splits: SplitName[] = ["train", "test", "all"];
const real = Object.fromEntries(splits.map((s) => [s, realSplit(all, s)])) as ResultsFile["real"];

console.log("synthetic mutations");
const synth = evalSynthetic();

console.log("findings and latency");
const findings = evalFindings(all);
const latency = evalLatency(all);

console.log("sampled language-model systems");
const sampled = evalSampled(all);

const results: ResultsFile = {
  meta: {
    generatedAt: new Date().toISOString(),
    command: "npm run eval",
    tau2Commit: meta.tau2Commit,
    profile: "strict",
    seed: 0,
    bootstrapResamples: 2000,
    sims: new Set(all.map((r) => r.simId)).size,
    writesTotal: all.length,
    writesAccepted: accepted.length,
    writesErrored: all.length - accepted.length,
    goldWrites: 176,
  },
  real,
  synthetic: synth.rows,
  latency,
  findings,
  sampled,
};

const out = path.resolve(process.cwd(), "data/results/results.json");
fs.mkdirSync(path.dirname(out), { recursive: true });
fs.writeFileSync(out, JSON.stringify(results, null, 2));

const pct = (x: { est: number; lo: number; hi: number }) => `${(100 * x.est).toFixed(1)}% [${(100 * x.lo).toFixed(1)}, ${(100 * x.hi).toFixed(1)}]`;
console.log("\nwrites", results.meta.writesTotal, "accepted", results.meta.writesAccepted, "errored", results.meta.writesErrored, "synthetic mutants", synth.total);
for (const s of splits) {
  const r = real[s];
  console.log(`\n[${s}] gold-matching n=${r.nGoldMatching}  non-gold n=${r.nNonGold}`);
  console.log("  gold-matching  BLOCK", pct(r.goldMatching.block), " ASK", pct(r.goldMatching.ask));
  console.log("  excl policy    BLOCK", pct(r.goldMatchingExcludingPolicyOrder.block), " ASK", pct(r.goldMatchingExcludingPolicyOrder.ask));
  console.log("  non-gold       BLOCK", pct(r.nonGold.block), " ASK", pct(r.nonGold.ask));
}
console.log("\nsynthetic recall (aegis_full / t0_t1 / tool):");
for (const r of synth.rows) console.log(" ", r.mutation.padEnd(18), "n=" + String(r.n).padEnd(4), pct(r.recall.aegis_full), "|", pct(r.recall.aegis_t0_t1), "|", pct(r.recall.tool_checks));
console.log("\nsampled (n gold=" + sampled.nGoldMatching + ", non-gold=" + sampled.nNonGold + ", frames missing=" + sampled.framesMissing + ")");
for (const [name, row] of Object.entries(sampled.systems)) console.log(" ", name.padEnd(18), "gold any", pct(row!.goldMatching.any), "| non-gold any", pct(row!.nonGold.any));
console.log("\nlatency us", latency, "\nfindings", findings);
