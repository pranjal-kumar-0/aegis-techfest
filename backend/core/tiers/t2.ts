import type { Ctx } from "../context";
import { RULES } from "../rules";
import { runRules, type TierResult } from "./run";

/**
 * Tier 2: resolve every ID to its database record and compare against the intent frame
 * built from the user's words. Lookups and comparisons are plain code.
 */
export const t2 = (ctx: Ctx): TierResult => runRules(RULES, ctx, 2);
