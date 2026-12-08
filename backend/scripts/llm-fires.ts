/** Dev aid: why the LLM-frame rules ask on gold-matching sampled calls. */
import { judgeSample } from "../lib/sample";
import { replay } from "../core/replay";
import { verify } from "../core/verify";
import { cachedFrame } from "../lib/frames";
import { loadDb, loadTraj } from "../lib/data";
const base = loadDb();
const sample = judgeSample();
const bySim = new Map<string, Set<number>>();
for (const i of sample) if (i.goldMatch) (bySim.get(i.simId) ?? bySim.set(i.simId, new Set()).get(i.simId)!).add(i.msg);
const counts: Record<string, number> = {};
const lines: string[] = [];
for (const [simId, msgs] of bySim) {
  for (const s of replay(loadTraj(simId), base, "strict", (t) => cachedFrame(t))) {
    if (!msgs.has(s.msg)) continue;
    const v = verify(s.ctx);
    for (const c of v.checks) if (c.status === "ask" || c.status === "fail") {
      counts[c.id] = (counts[c.id] ?? 0) + 1;
      if (lines.length < 28) lines.push(`${simId} ${s.ctx.call.name} ${c.id}: ${c.message.slice(0, 170)}`);
    }
  }
}
console.log(counts);
console.log(lines.join("\n"));
