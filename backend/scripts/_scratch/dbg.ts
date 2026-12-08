import { replay } from "../../core/replay";
import { RULES } from "../../core/rules";
import { intentOf } from "../../core/rules/intent";
import { loadDb, loadIndex, loadTraj } from "../../lib/data";
const sim = process.argv[2]!;
const e = loadIndex().find((x) => x.id === sim)!;
if (e.split !== "train") throw new Error("train only");
for (const s of replay(loadTraj(sim), loadDb())) {
  const it = intentOf(s.ctx);
  console.log("WRITE", s.ctx.call.name, JSON.stringify(s.ctx.call.args), "accepted", s.accepted);
  console.log(" selectors", JSON.stringify(it.selectors), "budget", !!it.totalBudget, "products", it.products.map(p=>p.value));
  for (const r of RULES) { if (!r.tools.includes(s.ctx.call.name)) continue; const o = r.run(s.ctx); if (o) console.log("  ", r.id, o.ok ? "ok" : "FAIL " + o.message.slice(0,150)); }
}
