import { matchesGold } from "../../core/gold";
import { replay, type FrameLookup } from "../../core/replay";
import { RULES } from "../../core/rules";
import type { Decision, Profile, Tier } from "../../core/verdict";
import { verify } from "../../core/verify";
import { t0 } from "../../core/tiers/t0";
import { t1 } from "../../core/tiers/t1";
import { loadDb, loadGold, loadIndex, loadTraj } from "../../lib/data";

export type Rec = {
  simId: string;
  msg: number;
  taskId: string;
  split: "train" | "test";
  tool: string;
  accepted: boolean;
  goldMatch: boolean;
  decision: Decision;
  decidedAt: Tier;
  /** rule ids that failed (BLOCK) or asked */
  fired: string[];
  /** fails only on a known policy-order rule */
  policyOrder: boolean;
  micros: number;
};

const POLICY_ORDER_IDS = new Set(RULES.filter((r) => r.policyOrder).map((r) => r.id));

/** Verify every write call of every recorded conversation. */
export function collect(opts: { profile?: Profile; tiers?: "t0t1" | "full"; frameFor?: FrameLookup } = {}): Rec[] {
  const base = loadDb();
  const gold = new Map(loadGold().map((t) => [t.id, t]));
  const out: Rec[] = [];
  for (const e of loadIndex()) {
    for (const s of replay(loadTraj(e.id), base, opts.profile ?? "strict", opts.frameFor)) {
      const v = opts.tiers === "t0t1" ? verify(s.ctx, [t0, t1]) : verify(s.ctx);
      const fired = v.checks.filter((c) => c.status === "fail" || c.status === "ask").map((c) => c.id);
      const failed = v.checks.filter((c) => c.status === "fail").map((c) => c.id);
      out.push({
        simId: e.id,
        msg: s.msg,
        taskId: e.taskId,
        split: e.split,
        tool: s.ctx.call.name,
        accepted: s.accepted,
        goldMatch: matchesGold(s.ctx.call, gold.get(e.taskId)),
        decision: v.decision,
        decidedAt: v.decidedAt,
        fired,
        policyOrder: failed.length > 0 && failed.every((id) => POLICY_ORDER_IDS.has(id)),
        micros: v.micros,
      });
    }
  }
  return out;
}
