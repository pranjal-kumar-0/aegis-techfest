import type { Ctx } from "../context";
import type { Rule } from "../rules/types";
import { severityOf } from "../rules/tuning";
import type { Check, Tier } from "../verdict";

export type TierResult = { checks: Check[]; blocked: boolean; asked?: boolean };

/** Run every rule of one tier that applies to this call. */
export function runRules(rules: Rule[], ctx: Ctx, tier: Tier): TierResult {
  const checks: Check[] = [];
  let blocked = false;
  let asked = false;
  for (const r of rules) {
    if (r.tier !== tier || !r.tools.includes(ctx.call.name)) continue;
    const out = r.run(ctx);
    if (out === null) continue;
    const severity = r.policyOrder && ctx.profile === "benchmark" ? "WARN" : severityOf(r);
    const status = out.ok ? "pass" : severity === "BLOCK" ? "fail" : severity === "ASK" ? "ask" : "warn";
    if (status === "fail") blocked = true;
    if (status === "ask") asked = true;
    checks.push({ id: r.id, tier, status, label: r.label, message: out.message ?? "", policy: r.policy, evidence: out.evidence });
  }
  return { checks, blocked, asked };
}
