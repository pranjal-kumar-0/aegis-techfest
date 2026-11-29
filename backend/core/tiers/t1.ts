import type { Ctx } from "../context";
import { RULES } from "../rules";
import { runRules, type TierResult } from "./run";

/** Tier 1: policy rules and provenance. Plain code over the database and the ledger. */
export const t1 = (ctx: Ctx): TierResult => runRules(RULES, ctx, 1);
