import type { Ctx } from "../context";
import type { WriteTool } from "../types";
import type { Tier } from "../verdict";

export type Outcome =
  | { ok: true; message?: string; evidence?: Record<string, unknown> }
  | { ok: false; message: string; evidence?: Record<string, unknown> }
  /** the rule does not apply to this call */
  | null;

export type Rule = {
  id: string;
  tier: Tier;
  tools: readonly WriteTool[];
  label: string;
  /** BLOCK stops the call. ASK sends it back to confirm with the user. WARN is only recorded. */
  severity: "BLOCK" | "ASK" | "WARN";
  /** BLOCK under the strict profile, WARN under the benchmark profile */
  policyOrder?: boolean;
  /** sentence of the retail policy this rule enforces */
  policy?: string;
  run: (ctx: Ctx) => Outcome;
};

export const ok = (message?: string, evidence?: Record<string, unknown>): Outcome => ({ ok: true, message, evidence });
export const fail = (message: string, evidence?: Record<string, unknown>): Outcome => ({ ok: false, message, evidence });
