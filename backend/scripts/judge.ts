/** LLM-judge baselines. Usage: tsx scripts/judge.ts --variant transcript|lookup|both --limit N --split train|test|all */
import fs from "node:fs";
import path from "node:path";
import { replay } from "../core/replay";
import { expandCall } from "../core/expand";
import { JUDGE_PROMPT_VERSION, JUDGE_SYSTEM, buildPrompt, parseJudge, summarize, type Variant } from "../core/judge";
import { loadDb, loadTraj } from "../lib/data";
import { complete } from "../lib/llm";
import { judgeSample } from "../lib/sample";

const POLICY = "/home/pranjalk/projects/techfest/vendor/tau2-bench/data/tau2/domains/retail/policy.md";
const OUT = path.resolve(import.meta.dirname, "../data/results/judge.json");
const MODEL = process.env.JUDGE_MODEL ?? "openai/gpt-oss-20b";

const arg = (n: string, d: string) => {
  const i = process.argv.indexOf(`--${n}`);
  return i >= 0 ? process.argv[i + 1] ?? d : d;
};
const variantArg = arg("variant", "both");
const variants: Variant[] = variantArg === "both" ? ["transcript", "lookup"] : [variantArg as Variant];
const limit = Number(arg("limit", "0"));
const split = arg("split", "all");
const concurrency = Math.max(1, Number(process.env.JUDGE_CONCURRENCY ?? 1));

const policy = fs.readFileSync(POLICY, "utf8");
const base = loadDb();
let sample = judgeSample().filter((s) => split === "all" || s.split === split);
if (limit > 0) sample = sample.slice(0, limit);

const bySim = new Map<string, typeof sample>();
for (const s of sample) bySim.set(s.simId, [...(bySim.get(s.simId) ?? []), s]);

type Item = { simId: string; msg: number; taskId: string; split: string; tool: string; goldMatch: boolean; variant: string; verdict: string; reason: string };
type Job = { item: Omit<Item, "variant" | "verdict" | "reason">; prompts: Record<Variant, string> };
const jobs: Job[] = [];
for (const [simId, wanted] of bySim) {
  const want = new Map(wanted.map((w) => [w.msg, w]));
  for (const s of replay(loadTraj(simId), base)) {
    const w = want.get(s.msg);
    if (!w) continue;
    const input = { policy, messages: s.ctx.messages, tool: s.ctx.call.name, args: s.ctx.call.args, expanded: expandCall(s.ctx.state, s.ctx.call, s.ctx.sessionUser) };
    jobs.push({
      item: { ...w, tool: s.ctx.call.name },
      prompts: { transcript: buildPrompt("transcript", input), lookup: buildPrompt("lookup", input) },
    });
  }
}

const items: Item[] = [];
const usage = { calls: 0, cached: 0, promptTokens: 0, completionTokens: 0 };
const tasks = jobs.flatMap((j) => variants.map((v) => ({ j, v })));
let next = 0;
async function worker() {
  while (next < tasks.length) {
    const { j, v } = tasks[next++]!;
    const r = await complete({ model: MODEL, system: JUDGE_SYSTEM, user: j.prompts[v], promptVersion: JUDGE_PROMPT_VERSION, maxTokens: Number(process.env.JUDGE_MAX_TOKENS ?? 250), reasoningEffort: "low" });
    usage.calls++;
    if (r.cached) usage.cached++;
    usage.promptTokens += r.promptTokens;
    usage.completionTokens += r.completionTokens;
    const p = parseJudge(r.text);
    items.push({ ...j.item, variant: v, verdict: p?.verdict ?? "unparsed", reason: p?.reason ?? r.text.slice(0, 200) });
  }
}
await Promise.all(Array.from({ length: concurrency }, worker));

fs.mkdirSync(path.dirname(OUT), { recursive: true });
fs.writeFileSync(OUT, JSON.stringify({ model: MODEL, promptVersion: JUDGE_PROMPT_VERSION, items, usage }, null, 1));
console.log(JSON.stringify({ usage, summary: summarize(items) }, null, 1));
