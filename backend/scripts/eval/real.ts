import type { DecisionRates, RealSplit, RuleRow, SplitName } from "../../core/results";
import { RULES } from "../../core/rules";
import { clusterProportion, type Obs } from "../../core/stats";
import type { Rec } from "./records";

const RESAMPLES = 2000;

function rates(rs: Rec[]): DecisionRates {
  const mk = (pred: (r: Rec) => boolean) => clusterProportion(rs.map((r): Obs => ({ cluster: r.taskId, hit: pred(r) })), RESAMPLES, 0);
  return {
    block: mk((r) => r.decision === "BLOCK"),
    ask: mk((r) => r.decision === "ASK"),
    any: mk((r) => r.decision === "BLOCK" || r.decision === "ASK"),
  };
}

export function realSplit(all: Rec[], split: SplitName): RealSplit {
  const acc = all.filter((r) => r.accepted && (split === "all" || r.split === split));
  const gold = acc.filter((r) => r.goldMatch);
  const non = acc.filter((r) => !r.goldMatch);

  const decidedAt: RealSplit["decidedAt"] = { "0": { allow: 0, ask: 0, block: 0 }, "1": { allow: 0, ask: 0, block: 0 }, "2": { allow: 0, ask: 0, block: 0 }, "3": { allow: 0, ask: 0, block: 0 } };
  for (const r of acc) decidedAt[String(r.decidedAt) as "0"][r.decision === "ALLOW" ? "allow" : r.decision === "ASK" ? "ask" : "block"]++;

  const rules: RuleRow[] = RULES.map((rule) => ({
    id: rule.id,
    tier: rule.tier,
    label: rule.label,
    severity: rule.severity,
    policy: rule.policy,
    firesOnGold: gold.filter((r) => r.fired.includes(rule.id)).length,
    firesOnNonGold: non.filter((r) => r.fired.includes(rule.id)).length,
  }));

  return {
    nAccepted: acc.length,
    nGoldMatching: gold.length,
    nNonGold: non.length,
    goldMatching: rates(gold),
    goldMatchingExcludingPolicyOrder: rates(gold.filter((r) => !r.policyOrder)),
    nonGold: rates(non),
    decidedAt,
    rules,
  };
}
