/**
 * Draft a rule for every clause of the retail policy and write data/policy/drafts.json.
 * Usage: npm run policy:draft -- [--limit N] [--delay MS] [--fresh]
 * Resumable (clauses with a current draft are kept), gentle (one call at a time, a pause after
 * each live call, stops after 3 failed clauses in a row). AEGIS_OFFLINE=1 reads only the LLM cache.
 */
import { splitPolicy } from "../core/policy/clauses";
import { draftAll, type Complete } from "../core/policy/draft";
import { loadPolicyText, loadStudio, loadSnapshot, saveSnapshot } from "../lib/policy";
import { complete, llmStats, offline } from "../lib/llm";

const arg = (n: string, d: string) => {
  const i = process.argv.indexOf(`--${n}`);
  return i >= 0 ? process.argv[i + 1] ?? d : d;
};
const MODEL = process.env.POLICY_MODEL ?? "openai/gpt-oss-20b";
const delay = Number(arg("delay", "2000"));
const limit = Number(arg("limit", "0")) || undefined;
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

const policy = loadPolicyText();
const clauses = splitPolicy(policy);
const existing = process.argv.includes("--fresh") ? [] : (loadSnapshot()?.drafts ?? []).map((d) => ({ ...d, model: d.model ?? "openai/gpt-oss-20b" }));

const ask: Complete = async (req) => {
  const r = await complete({
    model: MODEL,
    system: req.system,
    user: req.user,
    promptVersion: req.promptVersion,
    json: true,
    maxTokens: 700,
    maxAttempts: 4,
    ...(MODEL.includes("gpt-oss") ? { reasoningEffort: "low" as const } : {}),
  });
  if (!r.cached && !offline()) await sleep(delay);
  return r;
};

console.log(`clauses ${clauses.length}, model ${MODEL}${offline() ? ", offline (cache only)" : ""}`);
const { drafts, progress } = await draftAll(clauses, existing, ask, (d) => saveSnapshot(d, policy), {
  limit,
  model: MODEL,
  onError: (e) => console.error(String(e instanceof Error ? e.message : e).slice(0, 200)),
  onClause: (c, d) => console.log(`${d.status.padEnd(8)} ${c.id}  ${d.votes.agree}/3`),
});
if (!existing.length || progress.done) saveSnapshot(drafts, policy);
console.log("progress", progress, llmStats());
if (progress.stoppedEarly) console.error("stopped after 3 failed clauses in a row; run again to resume");

const { summary } = loadStudio();
console.log("coverage", summary);
