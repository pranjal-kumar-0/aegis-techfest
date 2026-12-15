/**
 * Fill the model-reader cache for every customer-message prefix that precedes an executed write.
 * Resumable: cached prefixes are skipped. Picks the model from AEGIS_FRAME_MODEL.
 * Run: AEGIS_FRAME_MODEL=claude-haiku-5-5 npx tsx scripts/fetch-frames.ts [limit] [concurrency]
 */
import { replay } from "../core/replay";
import { cachedFrame, fetchFrame, frameModel } from "../lib/frames";
import { llmStats } from "../lib/llm";
import { loadDb, loadIndex, loadTraj } from "../lib/data";

const LIMIT = Number(process.argv[2] ?? Infinity);
const CONCURRENCY = Number(process.argv[3] ?? 6);

const base = loadDb();
const seen = new Set<string>();
const pending: string[][] = [];
for (const e of loadIndex())
  for (const s of replay(loadTraj(e.id), base)) {
    if (!s.accepted) continue;
    const t = s.ctx.messages.flatMap((m) => (m.role === "user" ? [m.content] : []));
    const k = t.join("\n");
    if (seen.has(k)) continue;
    seen.add(k);
    if (!cachedFrame(t)) pending.push(t);
  }

const todo = pending.slice(0, LIMIT);
console.log(`model ${frameModel()}: ${seen.size} prefixes, ${pending.length} missing, fetching ${todo.length} with ${CONCURRENCY} at a time`);

let done = 0, empty = 0, failed = 0;
let next = 0;
async function worker() {
  while (next < todo.length) {
    const t = todo[next++]!;
    try {
      const f = await fetchFrame(t);
      if (!f) empty++;
    } catch (e) {
      failed++;
      console.error(String(e).slice(0, 160));
      if (failed >= 10) throw new Error("too many failures, stopping");
    }
    if (++done % 50 === 0) console.log(`${done}/${todo.length}`, llmStats(), { unparsed: empty, failed });
  }
}
await Promise.all(Array.from({ length: CONCURRENCY }, worker));
console.log("finished", done, llmStats(), { unparsed: empty, failed });
