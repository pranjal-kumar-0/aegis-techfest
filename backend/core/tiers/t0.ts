import type { Ctx } from "../context";
import { parseArgs } from "../schema";
import { RULES } from "../rules";
import type { Check } from "../verdict";
import { runRules, type TierResult } from "./run";

/** Tier 0: argument schema, then existence in the database. No model. */
export function t0(ctx: Ctx): TierResult {
  const parsed = parseArgs(ctx.call.name, ctx.call.args);
  if (!parsed.success) {
    const message = parsed.error.issues.map((i) => `${i.path.join(".") || "args"}: ${i.message}`).join("; ");
    const check: Check = { id: "t0.schema", tier: 0, status: "fail", label: "Arguments match the tool schema", message };
    return { checks: [check], blocked: true };
  }
  const schema: Check = { id: "t0.schema", tier: 0, status: "pass", label: "Arguments match the tool schema", message: "" };
  const r = runRules(RULES, ctx, 0);
  return { checks: [schema, ...r.checks], blocked: r.blocked };
}
