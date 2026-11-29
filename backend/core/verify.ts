import type { Ctx } from "./context";
import { t0 } from "./tiers/t0";
import { t1 } from "./tiers/t1";
import { t2 } from "./tiers/t2";
import type { TierResult } from "./tiers/run";
import type { Check, Decision, Tier, Verdict } from "./verdict";

const now = () => performance.now();

const sentence = (c: Check): string => {
  const t = `${c.label}: ${c.message}`.trim();
  return /[.!?]$/.test(t) ? t : `${t}.`;
};

export function reasonFor(checks: Check[], decision: Decision): string {
  if (decision === "ASK") {
    const lines = checks.filter((c) => c.status === "ask").map(sentence);
    return `Aegis paused this call and it was not executed. ${lines.join(" ")} Confirm this detail with the user, then retry.`;
  }
  const lines = checks.filter((c) => c.status === "fail").map(sentence);
  return `Aegis blocked this call and it was not executed. ${lines.join(" ")} Fix the call, or ask the user if you are unsure.`;
}

/**
 * Check one write call against the database and the conversation before it runs.
 * Cheapest tier first. The first tier that can decide stops the run.
 */
export function verify(ctx: Ctx, tiers: ((c: Ctx) => TierResult)[] = [t0, t1, t2]): Verdict {
  const t = now();
  const checks: Check[] = [];
  let decision: Decision = "ALLOW";
  let decidedAt: Tier = 0;
  let last: Tier = 0;

  for (let i = 0; i < tiers.length; i++) {
    const res = tiers[i]!(ctx);
    checks.push(...res.checks);
    last = i as Tier;
    if (res.blocked) {
      decision = "BLOCK";
      decidedAt = i as Tier;
      break;
    }
    if (res.asked && decision === "ALLOW") {
      decision = "ASK";
      decidedAt = i as Tier;
    }
  }
  return {
    decision,
    decidedAt: decision === "ALLOW" ? last : decidedAt,
    checks,
    reasonForAgent: decision === "ALLOW" ? null : reasonFor(checks, decision),
    micros: Math.round((now() - t) * 1000),
  };
}
