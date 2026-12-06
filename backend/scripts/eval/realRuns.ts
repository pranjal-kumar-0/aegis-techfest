import { isWriteTool } from "../../core/types";
import { replay, type FrameLookup } from "../../core/replay";
import type { RunInput, WriteRow } from "../../core/realFailures";
import { verify } from "../../core/verify";
import { loadDb, loadGold, loadIndex, loadTraj } from "../../lib/data";

/** Replay every recorded run through Aegis and keep each write call with its decision. */
export function realRuns(frameFor?: FrameLookup): RunInput[] {
  const base = loadDb();
  const gold = new Map(loadGold().map((t) => [t.id, t]));
  return loadIndex().map((e) => {
    const writes: WriteRow[] = [];
    for (const s of replay(loadTraj(e.id), base, "strict", frameFor)) {
      const v = verify(s.ctx);
      writes.push({
        msg: s.msg,
        name: s.ctx.call.name,
        args: s.ctx.call.args,
        accepted: s.accepted,
        decision: v.decision,
        tier: v.decidedAt,
        reason: v.reasonForAgent,
        fired: v.checks.filter((c) => c.status === "fail" || c.status === "ask").map((c) => c.id),
      });
    }
    const task = gold.get(e.taskId);
    return {
      simId: e.id,
      taskId: e.taskId,
      model: e.model,
      reward: e.reward,
      writes,
      goldWrites: (task?.actions ?? []).filter((a) => isWriteTool(a.name)),
    };
  });
}
