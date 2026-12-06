/**
 * Aegis on real agent failures. Replays every write of every recorded run, classifies the
 * failing runs against the benchmark gold, and writes data/results/real-failures.json plus a
 * seeded review sample. "Wrong" means "differs from gold". Not hand labelled.
 * Run: npm run eval:real
 * Optional: REAL_FETCH=1 fetches missing language-model frames first (resumable, via the disk
 * cache); REAL_FETCH_LIMIT caps calls per run. AEGIS_OFFLINE=1 never touches the network.
 */
import fs from "node:fs";
import path from "node:path";
import { mulberry32 } from "../core/rng";
import { RUN_CLASSES, classifyRun, isFailing, outcomeOf, summarize, wrongWrites, executed, type RunInput, type Summary, type WriteRow } from "../core/realFailures";
import { replay } from "../core/replay";
import { FRAME_MODEL } from "../core/frame/llm";
import { cachedFrame, fetchFrame } from "../lib/frames";
import { loadDb, loadGold, loadIndex, loadTraj } from "../lib/data";
import { llmStats, offline } from "../lib/llm";
import { realRuns } from "./eval/realRuns";
import { summariesBySplit } from "./eval/splits";

const SAMPLE_WRONG = 40;
const SAMPLE_MISSED = 20;
const LIMIT = Number(process.env.REAL_FETCH_LIMIT ?? 200);

const userTexts = (ms: { role: string; content?: string | null }[]) => ms.flatMap((m) => (m.role === "user" ? [m.content as string] : []));

/** Distinct customer-message prefixes of every executed write, failing runs first. */
function prefixes(): string[][] {
  const base = loadDb();
  const failing = [] as string[][];
  const passing = [] as string[][];
  const seen = new Set<string>();
  for (const e of loadIndex()) {
    for (const s of replay(loadTraj(e.id), base)) {
      if (!s.accepted) continue;
      const t = userTexts(s.ctx.messages);
      const k = t.join("\n");
      if (seen.has(k)) continue;
      seen.add(k);
      (e.reward < 1 ? failing : passing).push(t);
    }
  }
  return [...failing, ...passing];
}

/** Fetch missing frames gently, one at a time. Stops after repeated failures (rate or daily limit). */
async function fetchMissing(): Promise<void> {
  const pending = prefixes().filter((t) => cachedFrame(t) === null).slice(0, LIMIT);
  console.log(`frames to fetch this run: ${pending.length} (limit ${LIMIT})`);
  let strikes = 0;
  for (const [i, t] of pending.entries()) {
    try {
      await fetchFrame(t);
      strikes = 0;
    } catch (e) {
      console.error(String(e).slice(0, 140));
      if (++strikes >= 3) break;
    }
    if ((i + 1) % 25 === 0) console.log(`${i + 1}/${pending.length}`, llmStats());
  }
}

if (process.env.REAL_FETCH === "1") {
  if (offline()) console.log("AEGIS_OFFLINE=1, skipping fetch");
  else await fetchMissing();
}

console.log("replaying (rules and lexical intent)");
const lexical = realRuns();
console.log("replaying (language-model intent where cached)");
let framed = 0, unframed = 0;
const llm = realRuns((texts) => {
  const f = cachedFrame(texts);
  f ? framed++ : unframed++;
  return f;
});
const coverage = framed + unframed ? framed / (framed + unframed) : 0;

const FULL = 0.99;
const primary: "llm" | "lexical" = coverage >= FULL ? "llm" : "lexical";
const runs = primary === "llm" ? llm : lexical;

const sampleRows = (r: RunInput) =>
  wrongWrites(r).map((w: WriteRow) => ({ msg: w.msg, tool: w.name, args: w.args, decision: w.decision, decidedAtTier: w.tier, reason: w.reason, rulesFired: w.fired }));

function shuffle<T>(xs: T[], seed: number): T[] {
  const rng = mulberry32(seed);
  const a = [...xs];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [a[i], a[j]] = [a[j]!, a[i]!];
  }
  return a;
}

const tasks = new Map(loadGold().map((t) => [t.id, t]));
const wrongRuns = runs.filter((r) => isFailing(r) && classifyRun(r) === "wrong_write");
const picked = shuffle(wrongRuns, 0).slice(0, SAMPLE_WRONG);
const pickedIds = new Set(picked.map((r) => r.simId));
const missedPool = wrongRuns.filter((r) => outcomeOf(r) === "missed" && !pickedIds.has(r.simId));
const sample = [...picked, ...shuffle(missedPool, 1).slice(0, SAMPLE_MISSED)].map((r) => ({
  simId: r.simId,
  taskId: r.taskId,
  model: r.model,
  customerRequest: tasks.get(r.taskId)?.reasonForCall,
  aegisOutcome: outcomeOf(r),
  agentWrongWrites: sampleRows(r),
  goldWrites: r.goldWrites,
}));

const variant = (rs: RunInput[]) => ({ ...summarize(rs), accepted: rs.reduce((n, r) => n + executed(r).length, 0) });
const summaries: Record<"lexical" | "llm", Summary> = { lexical: variant(lexical), llm: variant(llm) };
const meta = JSON.parse(fs.readFileSync(path.resolve(process.cwd(), "data/compact/meta.json"), "utf8")) as { tau2Commit: string };

const out = {
  meta: {
    generatedAt: new Date().toISOString(),
    command: "npm run eval:real",
    tau2Commit: meta.tau2Commit,
    profile: "strict",
    seed: 0,
    bootstrapResamples: 2000,
    runs: runs.length,
    rejectedWrites: runs.reduce((n, r) => n + r.writes.filter((w) => !w.accepted).length, 0),
    primary,
    frameModel: FRAME_MODEL,
    frameCoverage: coverage,
    classes: RUN_CLASSES,
    caveat: "Wrong means differs from the benchmark's gold action. Gold is not always correct. These are not hand labelled results.",
    sample: { wrong: SAMPLE_WRONG, missed: SAMPLE_MISSED, file: "real-failures-sample.json" },
  },
  summary: summaries[primary],
  variants: summaries,
  /** lexical replay by task split; rules were tuned on train only, test is the frozen holdout */
  splits: summariesBySplit(lexical),
};

/** Benchmark text can hold typographic dashes; the repo bans them, so output uses a hyphen. */
const plain = (_k: string, v: unknown) => (typeof v === "string" ? v.replace(/[\u2013\u2014]/g, "-") : v);

const dir = path.resolve(process.cwd(), "data/results");
fs.mkdirSync(dir, { recursive: true });
fs.writeFileSync(path.join(dir, "real-failures.json"), JSON.stringify(out, plain, 2));
fs.writeFileSync(path.join(dir, "real-failures-sample.json"), JSON.stringify({ caveat: out.meta.caveat, seed: 0, items: sample }, plain, 2));

const pct = (x: { est: number; lo: number; hi: number }) => `${(100 * x.est).toFixed(1)}% [${(100 * x.lo).toFixed(1)}, ${(100 * x.hi).toFixed(1)}]`;
console.log(`\nprimary variant: ${primary}  (frame coverage ${(100 * coverage).toFixed(1)}%)`);
for (const [name, s] of Object.entries(summaries)) {
  console.log(`\n[${name}] failing ${s.failing}, passing ${s.passing}`, s.classes);
  console.log("  wrong-write runs", s.wrong, " caught", pct(s.caught), " missed", pct(s.missed));
  console.log("  of failing: rules", pct(s.ofFailing.rules), "intent", pct(s.ofFailing.intent), "missed", pct(s.ofFailing.missed), "no wrong write", pct(s.ofFailing.noWrongWrite));
  console.log("  false flags: passing runs", pct(s.falseFlag.runs), " passing writes", pct(s.falseFlag.writes));
}
for (const [k, m] of Object.entries(out.splits)) console.log(`\n[split ${k}] wrong-write runs ${m.wrong.n} recall ${pct(m.caught)} passing runs flagged ${pct(m.falseFlag.runs)}`);
console.log("\nsample items", sample.length, llmStats());
