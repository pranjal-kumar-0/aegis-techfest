/** Dev aid: per-rule firing on gold-matching vs non-gold accepted calls. Default split: train only. */
import { canon, matchesGold } from "../core/gold";
import { replay } from "../core/replay";
import { verify } from "../core/verify";
import { loadDb, loadGold, loadIndex, loadTraj } from "../lib/data";

const split = (process.argv[2] ?? "train") as "train" | "test" | "all";
const base = loadDb();
const gold = new Map(loadGold().map((t) => [t.id, t]));
type Stat = { gold: number; non: number };
const rules = new Map<string, Stat>();
const bump = (id: string, g: boolean) => {
  const s = rules.get(id) ?? { gold: 0, non: 0 };
  g ? s.gold++ : s.non++;
  rules.set(id, s);
};
let nGold = 0, nNon = 0, blockGold = 0, blockNon = 0, askGold = 0, askNon = 0;
const goldFires: string[] = [];
for (const e of loadIndex()) {
  if (split !== "all" && e.split !== split) continue;
  for (const s of replay(loadTraj(e.id), base)) {
    if (!s.accepted) continue;
    const g = matchesGold(s.ctx.call, gold.get(e.taskId));
    g ? nGold++ : nNon++;
    const v = verify(s.ctx);
    if (v.decision === "BLOCK") g ? blockGold++ : blockNon++;
    if (v.decision === "ASK") g ? askGold++ : askNon++;
    for (const c of v.checks) if (c.status === "fail" || c.status === "ask") {
      bump(c.id, g);
      if (g && c.tier === 2) goldFires.push(`${e.id} ${s.ctx.call.name} ${c.id}: ${c.message}`);
    }
  }
}
console.log(`split=${split} gold-matching=${nGold} non-gold=${nNon}`);
console.log(`ASK   on gold-matching: ${askGold} (${((100 * askGold) / nGold).toFixed(1)}%)   ASK   on non-gold: ${askNon} (${((100 * askNon) / nNon).toFixed(1)}%)`);
console.log(`BLOCK on gold-matching: ${blockGold} (${((100 * blockGold) / nGold).toFixed(1)}%)   BLOCK on non-gold: ${blockNon} (${((100 * blockNon) / nNon).toFixed(1)}%)`);
console.log("rule".padEnd(52), "gold".padStart(5), "non".padStart(5));
[...rules].sort((a, b) => b[1].gold - a[1].gold).forEach(([id, s]) => console.log(id.padEnd(52), String(s.gold).padStart(5), String(s.non).padStart(5)));
if (process.argv[3] === "-v") console.log(goldFires.slice(0, 40).join("\n"));
