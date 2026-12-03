/** Dev aid: which argument differs between each non-gold write and its closest gold action. */
import { canon, matchesGold } from "../core/gold";
import { replay } from "../core/replay";
import { verify } from "../core/verify";
import { loadDb, loadGold, loadIndex, loadTraj } from "../lib/data";

const base = loadDb();
const gold = new Map(loadGold().map((t) => [t.id, t]));
const diffKeys: Record<string, number> = {};
const noGoldOfTool: Record<string, number> = {};
const seen = new Set<string>();
for (const e of loadIndex()) {
  for (const s of replay(loadTraj(e.id), base)) {
    if (!s.accepted) continue;
    const task = gold.get(e.taskId)!;
    if (matchesGold(s.ctx.call, task)) continue;
    if (verify(s.ctx).decision === "BLOCK") continue;
    const key = e.taskId + canon(s.ctx.call.name, s.ctx.call.args);
    if (seen.has(key)) continue;
    seen.add(key);
    const same = task.actions.filter((g) => g.name === s.ctx.call.name);
    if (!same.length) { noGoldOfTool[s.ctx.call.name] = (noGoldOfTool[s.ctx.call.name] ?? 0) + 1; continue; }
    let best: string[] | null = null;
    for (const g of same) {
      const a: any = s.ctx.call.args, b: any = g.args;
      const d = [...new Set([...Object.keys(a), ...Object.keys(b)])].filter((k) => JSON.stringify(a[k]) !== JSON.stringify(b[k]));
      if (!best || d.length < best.length) best = d;
    }
    const k = `${s.ctx.call.name} :: ${best!.join(",") || "(order only)"}`;
    diffKeys[k] = (diffKeys[k] ?? 0) + 1;
  }
}
console.log("unique non-gold, T0/T1-passing calls:", seen.size);
console.log("tool not in gold for task:", noGoldOfTool);
Object.entries(diffKeys).sort((a, b) => b[1] - a[1]).forEach(([k, v]) => console.log(String(v).padStart(3), k));
