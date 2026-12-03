/** Extract and cache the intent frame for every distinct set of customer messages. Run: npm run frames */
import { replay } from "../core/replay";
import { judgeSample } from "../lib/sample";
import { llmStats } from "../lib/llm";
import { cachedFrame, fetchFrame } from "../lib/frames";
import { loadDb, loadIndex, loadTraj } from "../lib/data";

const CONCURRENCY = Number(process.env.FRAMES_CONCURRENCY ?? 2);
const LIMIT = Number(process.env.FRAMES_LIMIT ?? Infinity);

const base = loadDb();
const wanted = new Set(judgeSample().map((i) => `${i.simId}:${i.msg}`));
const todo = new Map<string, string[]>();
for (const e of loadIndex()) {
  for (const s of replay(loadTraj(e.id), base)) {
    if (!s.accepted || !wanted.has(`${e.id}:${s.msg}`)) continue;
    const texts = s.ctx.messages.flatMap((m) => (m.role === "user" ? [m.content] : []));
    todo.set(texts.join("\n"), texts);
  }
}
const pending = [...todo.values()].filter((t) => cachedFrame(t) === null).slice(0, LIMIT);
console.log(`distinct prefixes ${todo.size}, to fetch ${pending.length}`);

let done = 0, failed = 0;
async function worker() {
  for (;;) {
    const t = pending.pop();
    if (!t) return;
    try {
      await fetchFrame(t);
    } catch (e) {
      failed++;
      if (failed <= 3) console.error(String(e).slice(0, 160));
    }
    if (++done % 50 === 0) console.log(`${done}/${pending.length + done}`, llmStats());
  }
}
await Promise.all(Array.from({ length: CONCURRENCY }, worker));
console.log("done", { done, failed }, llmStats());
