/**
 * Word patterns versus the language-model reader, scored on the same hand adjudicated labels.
 * Replays every run twice: with the regex reader, and with cached model frames where they exist.
 * Joins each replayed write with the labels from data/labels/adjudication by run id and message
 * index. Never calls the network: fill the cache first with REAL_FETCH=1 npm run eval:real.
 * Run: npx tsx scripts/adjudicate-llm.ts   Writes data/results/reader-compare.json
 */
import fs from "node:fs";
import path from "node:path";
import { executed, isFailing, type RunInput } from "../core/realFailures";
import { clusterProportion, type Obs } from "../core/stats";
import type { Interval } from "../core/results";
import { cachedFrame, frameModel } from "../lib/frames";
import { realRuns } from "./eval/realRuns";
import type { ReaderCompareFile } from "../core/adjudicated";

const DIR = path.resolve(import.meta.dirname, "../data/labels/adjudication");
const OUT = path.resolve(import.meta.dirname, "../data/results/reader-compare.json");

type Label = { case: string; tag: string; label?: string; pause?: string };
type Manifest = { cases: { case: string; kind: "W" | "P"; simId: string; taskId: string; split: string; targets: { tag: string; msg: number; name: string; args: Record<string, unknown> }[] }[] };
/** One assistant message can hold several calls, so a write is keyed by run, message, tool and arguments. */
const wkey = (sim: string, msg: number, name: string, args: unknown) => `${sim}@${msg}@${name}@${JSON.stringify(args)}`;

const manifest = JSON.parse(fs.readFileSync(path.join(DIR, "manifest.json"), "utf8")) as Manifest;
const labels = new Map<string, Label>();
for (const f of fs.readdirSync(path.join(DIR, "labels")).filter((x) => x.endsWith(".jsonl") && !x.startsWith("r2")).sort())
  for (const line of fs.readFileSync(path.join(DIR, "labels", f), "utf8").split("\n").filter(Boolean)) {
    const l = JSON.parse(line) as Label;
    labels.set(`${l.case}/${l.tag}`, l);
  }

let framed = 0, unframed = 0;
const lexical = realRuns();
const llm = realRuns((t) => {
  const f = cachedFrame(t);
  f ? framed++ : unframed++;
  return f;
});
const coverage = framed / Math.max(1, framed + unframed);

const share = (o: Obs[]): Interval => clusterProportion(o, 2000, 0);
const flaggedAt = (runs: RunInput[]) => {
  const m = new Map<string, { flagged: boolean; tier: number }>();
  for (const r of runs) for (const w of r.writes.filter((x) => x.accepted)) m.set(wkey(r.simId, w.msg, w.name, w.args), { flagged: w.decision !== "ALLOW", tier: w.tier });
  return m;
};

type At = Map<string, { flagged: boolean; tier: number }>;
/** Flag a write when either reader flags it. */
const union = (a: At, b: At): At => new Map([...a].map(([k, v]) => [k, { flagged: v.flagged || (b.get(k)?.flagged ?? false), tier: v.tier }]));

function score(runs: RunInput[], at: At = flaggedAt(runs)) {
  const W = manifest.cases.filter((c) => c.kind === "W");
  const realRun = (c: (typeof W)[number]) => c.targets.some((t) => labels.get(`${c.case}/${t.tag}`)?.label === "REAL_ERROR");
  const caught = (c: (typeof W)[number]) => c.targets.some((t) => labels.get(`${c.case}/${t.tag}`)?.label === "REAL_ERROR" && at.get(wkey(c.simId, t.msg, t.name, t.args))?.flagged);
  const fine = (c: (typeof W)[number]) => !realRun(c) && c.targets.every((t) => ["SIM_ERROR", "ACCEPTABLE"].includes(labels.get(`${c.case}/${t.tag}`)?.label ?? ""));
  const anyFlag = (c: (typeof W)[number]) => c.targets.some((t) => at.get(wkey(c.simId, t.msg, t.name, t.args))?.flagged);
  const real = W.filter(realRun);
  const passing = runs.filter((r) => !isFailing(r));
  const P = manifest.cases.filter((c) => c.kind === "P");
  const pw = P.flatMap((c) => c.targets.map((t) => ({ task: c.taskId, pause: labels.get(`${c.case}/${t.tag}`)?.pause, f: at.get(wkey(c.simId, t.msg, t.name, t.args))?.flagged ?? false })));
  return {
    realMistakesStopped: share(real.map((c) => ({ cluster: c.taskId, hit: caught(c) }))),
    realMistakesStoppedTest: share(real.filter((c) => c.split === "test").map((c) => ({ cluster: c.taskId, hit: caught(c) }))),
    fineRunsFlagged: share(W.filter(fine).map((c) => ({ cluster: c.taskId, hit: anyFlag(c) }))),
    passingRunsFlagged: share(passing.map((r) => ({ cluster: r.taskId, hit: executed(r).some((w) => at.get(wkey(r.simId, w.msg, w.name, w.args))?.flagged) }))),
    /** on the 231 labelled passing writes: flags on writes reviewers said needed no pause */
    labelledPassingWrites: { n: pw.length, flaggedNotNeeded: pw.filter((w) => w.f && w.pause === "NOT_NEEDED").length, flaggedNeeded: pw.filter((w) => w.f && w.pause === "NEEDED").length },
  };
}

const out: ReaderCompareFile = {
  meta: {
    generatedAt: new Date().toISOString(),
    command: "npx tsx scripts/adjudicate-llm.ts",
    frameModel: frameModel(),
    frameCoverage: coverage,
    note: "Same engine, same labels. Only the reader of the customer's words differs. Writes without a cached frame fall back to the word patterns.",
  },
  lexical: score(lexical),
  llm: score(llm),
  either: score(lexical, union(flaggedAt(lexical), flaggedAt(llm))),
};
fs.writeFileSync(OUT, JSON.stringify(out, null, 2));

const pct = (x: Interval) => `${(100 * x.est).toFixed(1)}% [${(100 * x.lo).toFixed(0)}, ${(100 * x.hi).toFixed(0)}]`;
console.log(`frame coverage ${(100 * coverage).toFixed(1)}%`);
for (const k of ["lexical", "llm", "either"] as const) {
  const s = out[k];
  console.log(`\n[${k}] real mistakes stopped ${pct(s.realMistakesStopped)}  test ${pct(s.realMistakesStoppedTest)}`);
  console.log(`  fine runs flagged ${pct(s.fineRunsFlagged)}  passing runs flagged ${pct(s.passingRunsFlagged)}`, s.labelledPassingWrites);
}
