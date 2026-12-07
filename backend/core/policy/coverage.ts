/** One row per clause: it has a rule, has no rule (with the reason), or its drafted rule was rejected by a gate. */
import type { Clause } from "./clauses";
import { draftKey, type DraftRecord } from "./draft";
import type { GateResult, Rejection, Flag } from "./types";

export type CoverageStatus = "rule" | "no_rule" | "rejected" | "undrafted";

export type CoverageRow = {
  clauseId: string;
  status: CoverageStatus;
  /** why there is no rule, or why the gates rejected it */
  reason: string | null;
  rejections: Rejection[];
  flags: Flag[];
  ruleId: string | null;
  /** true when the runs did not agree, so "no rule" is a weak answer */
  unstable: boolean;
};

export type CoverageSummary = { clauses: number; rule: number; no_rule: number; rejected: number; undrafted: number };

/** `gates` is keyed by clause id and only holds clauses whose draft is a rule. */
export function buildCoverage(clauses: Clause[], drafts: DraftRecord[], gates: Map<string, GateResult>): { rows: CoverageRow[]; summary: CoverageSummary } {
  const byId = new Map(drafts.map((d) => [d.clauseId, d]));
  const rows = clauses.map((c): CoverageRow => {
    const d = byId.get(c.id);
    const base = { clauseId: c.id, rejections: [], flags: [], ruleId: null, unstable: false, reason: null };
    if (!d || d.key !== draftKey(c)) return { ...base, status: "undrafted" };
    if (d.status !== "rule") return { ...base, status: "no_rule", reason: d.reason ?? null, unstable: d.status === "unstable" };
    const g = gates.get(c.id);
    if (!g) return { ...base, status: "undrafted" };
    if (g.status === "reject") return { ...base, status: "rejected", reason: g.reasons.map((r) => r.detail).join("; "), rejections: g.reasons };
    return { ...base, status: "rule", ruleId: g.rule.id, flags: g.flags };
  });
  const count = (s: CoverageStatus) => rows.filter((r) => r.status === s).length;
  return { rows, summary: { clauses: rows.length, rule: count("rule"), no_rule: count("no_rule"), rejected: count("rejected"), undrafted: count("undrafted") } };
}
