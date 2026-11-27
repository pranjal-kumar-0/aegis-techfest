/**
 * Severity overrides measured on the TRAIN split by scripts/rule-precision.ts. The json file is
 * generated, never hand edited. A rule listed there with a severity of WARN still runs and is
 * recorded in the verdict, but it no longer asks or blocks.
 */
import tuningFile from "./tuning.json";
import type { Rule } from "./types";

export type RuleStat = { fires: number; onGold: number; onNonGold: number; precision: number | null; severity: Rule["severity"] };
export type Tuning = { split: "train"; writes: number; baseRate: number; minFires: number; minPrecision: number; rules: Record<string, RuleStat> };

/** A rule needs at least this many fires on train before it can be demoted. */
export const MIN_FIRES = 8;

/** Policy rules (tiers 0 and 1) are never tuned: they come from the written policy, not from gold. */
const TUNABLE = (id: string) => id.startsWith("t2.");

/** Demote when the rule fires often enough and fewer than `minPrecision` of its fires are on wrong writes. */
export function demoted(t: Tuning, id: string): boolean {
  const r = t.rules[id];
  return !!r && TUNABLE(id) && r.fires >= t.minFires && r.precision !== null && r.precision < t.minPrecision;
}

const file = tuningFile as unknown as Tuning;

/** Severity to use at run time for a rule. */
export function severityOf(rule: Rule): Rule["severity"] {
  const t = file.rules[rule.id];
  return t && TUNABLE(rule.id) && t.severity === "WARN" ? "WARN" : rule.severity;
}
