/** Build data/labels/units.json: unique accepted non-gold write calls, without any Aegis verdicts. */
import { canon, matchesGold } from "../core/gold";
import { replay } from "../core/replay";
import { expandCall } from "../core/expand";
import { unitId, type AuditUnit } from "../core/audit";
import { loadDb, loadGold, loadIndex, loadTraj } from "../lib/data";
import { saveUnits } from "../lib/labels";

const base = loadDb();
const gold = new Map(loadGold().map((t) => [t.id, t]));
const units = new Map<string, AuditUnit>();
let calls = 0;

for (const e of loadIndex()) {
  const task = gold.get(e.taskId);
  if (!task) continue;
  const traj = loadTraj(e.id);
  for (const s of replay(traj, base)) {
    if (!s.accepted || matchesGold(s.ctx.call, task)) continue;
    calls++;
    const id = unitId(e.taskId, canon(s.ctx.call.name, s.ctx.call.args));
    const have = units.get(id);
    if (have) {
      have.sims.push(e.id);
      continue;
    }
    units.set(id, {
      id,
      taskId: e.taskId,
      split: e.split,
      sims: [e.id],
      simId: e.id,
      msg: s.msg,
      tool: s.ctx.call.name,
      args: s.ctx.call.args,
      scenario: { reasonForCall: task.reasonForCall, knownInfo: task.knownInfo },
      expanded: expandCall(s.ctx.state, s.ctx.call, s.ctx.sessionUser),
      transcript: s.ctx.messages,
      goldRevealed: task.actions,
    });
  }
}
const list = [...units.values()].sort((a, b) => a.id.localeCompare(b.id));
saveUnits(list);
console.log(`calls=${calls} units=${list.length} tasks=${new Set(list.map((u) => u.taskId)).size}`);
