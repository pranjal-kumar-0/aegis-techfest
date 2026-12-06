import { canon, matchesGold } from "../../core/gold";
import { mutants } from "../../core/mutate";
import { mulberry32 } from "../../core/rng";
import { replay } from "../../core/replay";
import type { Interval, MutationType, SyntheticRow, SystemName } from "../../core/results";
import { clusterProportion, type Obs } from "../../core/stats";
import { t0 } from "../../core/tiers/t0";
import { t1 } from "../../core/tiers/t1";
import { toolRejects } from "../../core/toolchecks";
import { verify } from "../../core/verify";
import { loadDb, loadGold, loadIndex, loadTraj } from "../../lib/data";

const SEEDS = [1, 2, 3, 4, 5];
const TYPES: MutationType[] = ["made_up_id", "other_user_record", "wrong_state", "changed_value", "same_user_swap", "identity_exchange"];

type Row = { cluster: string; type: MutationType; tool: boolean; t0t1: boolean; full: boolean };

/**
 * Break each benchmark-gold write call in six ways, at its real position in a conversation
 * that earned full reward, and see which systems notice.
 */
export function evalSynthetic(): { rows: SyntheticRow[]; total: number } {
  const base = loadDb();
  const gold = new Map(loadGold().map((t) => [t.id, t]));
  const chosen = new Map<string, string>();
  for (const e of loadIndex()) if (e.reward === 1 && e.writes.length && !chosen.has(e.taskId)) chosen.set(e.taskId, e.id);

  const rows: Row[] = [];
  const seen = new Set<string>();
  for (const [taskId, simId] of chosen) {
    for (const s of replay(loadTraj(simId), base)) {
      if (!s.accepted || !matchesGold(s.ctx.call, gold.get(taskId))) continue;
      for (const seed of SEEDS) {
        const rng = mulberry32(seed * 100003 + Number(taskId) * 31 + s.msg);
        for (const m of mutants(s.ctx, rng)) {
          const key = `${taskId}|${s.msg}|${m.type}|${canon(s.ctx.call.name, m.args)}`;
          if (seen.has(key)) continue;
          seen.add(key);
          const original = s.ctx.call;
          s.ctx.call = { ...original, args: m.args };
          const flagged = (d: string) => d === "BLOCK" || d === "ASK";
          rows.push({
            cluster: taskId,
            type: m.type,
            tool: toolRejects(s.ctx.call, s.ctx.state) !== null,
            t0t1: flagged(verify(s.ctx, [t0, t1]).decision),
            full: flagged(verify(s.ctx).decision),
          });
          s.ctx.call = original;
        }
      }
    }
  }

  const iv = (rs: Row[], f: (r: Row) => boolean): Interval => clusterProportion(rs.map((r): Obs => ({ cluster: r.cluster, hit: f(r) })), 2000, 0);
  const out: SyntheticRow[] = TYPES.map((type) => {
    const rs = rows.filter((r) => r.type === type);
    const recall: Record<SystemName, Interval> = {
      no_guard: iv(rs, () => false),
      tool_checks: iv(rs, (r) => r.tool),
      aegis_t0_t1: iv(rs, (r) => r.t0t1),
      aegis_full: iv(rs, (r) => r.full),
    };
    return { mutation: type, n: rs.length, toolRejects: recall.tool_checks, recall };
  });
  return { rows: out, total: rows.length };
}
