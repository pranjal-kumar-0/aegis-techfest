/**
 * Run policy rules over recorded calls. A small in-house evaluator with the json-rules-engine
 * condition shape (all, any, fact, operator, value). The library is async and builds an engine per
 * call, a poor fit for replaying thousands of calls against facts that read a live context.
 */
import type { Ctx } from "../context";
import type { Decision } from "../verdict";
import { FACT_BY_ID, OPERATOR_BY_ID } from "./vocabulary";
import { isLeaf, toolsOf, type Node, type PolicyRule, type Primitive } from "./types";

export const REFUSAL_FLAG = 0.9;

export type Facts = (id: string) => Primitive | undefined;

/** Fact values for one call, computed on first use. A provider that throws counts as unknown. */
export function factsFor(ctx: Ctx): Facts {
  const memo = new Map<string, Primitive | undefined>();
  return (id) => {
    if (!memo.has(id)) {
      let v: Primitive | undefined;
      try {
        v = FACT_BY_ID.get(id)?.provide(ctx);
      } catch {
        v = undefined;
      }
      memo.set(id, v);
    }
    return memo.get(id);
  };
}

export function holds(n: Node, facts: Facts): boolean {
  if (isLeaf(n)) {
    const v = facts(n.fact);
    const op = OPERATOR_BY_ID.get(n.operator);
    return v !== undefined && !!op && op.apply(v, n.value);
  }
  return "all" in n ? n.all.every((k) => holds(k, facts)) : n.any.some((k) => holds(k, facts));
}

export const appliesTo = (r: PolicyRule, ctx: Ctx) => toolsOf(r).includes(ctx.call.name);
export const fires = (r: PolicyRule, ctx: Ctx, facts: Facts = factsFor(ctx)) => appliesTo(r, ctx) && holds(r.conditions, facts);

export const fillMessage = (r: PolicyRule, facts: Facts) => r.message.replace(/\{([^}]+)\}/g, (_, id: string) => String(facts(id) ?? "unknown"));

export type RuleDecision = { decision: Decision; fired: { ruleId: string; severity: PolicyRule["severity"]; message: string }[] };

/** BLOCK beats ASK beats allow. WARN is recorded and does not stop the call. */
export function decide(rules: PolicyRule[], ctx: Ctx): RuleDecision {
  const facts = factsFor(ctx);
  const fired = rules.filter((r) => fires(r, ctx, facts)).map((r) => ({ ruleId: r.id, severity: r.severity, message: fillMessage(r, facts) }));
  const decision: Decision = fired.some((f) => f.severity === "BLOCK") ? "BLOCK" : fired.some((f) => f.severity === "ASK") ? "ASK" : "ALLOW";
  return { decision, fired };
}

export type Sample = { simId: string; msg: number; passing: boolean; ctx: Ctx; existing: Decision };
export type Counts = { calls: number; block: number; ask: number; warn: number };
const zero = (): Counts => ({ calls: 0, block: 0, ask: 0, warn: 0 });

export type RuleStats = {
  ruleId: string;
  passing: Counts;
  failing: Counts;
  /** share of this rule's tool calls in passing runs that it refuses (BLOCK or ASK) */
  passingRefusalRate: number | null;
  flagged: boolean;
  /** calls this rule fires on where the hand-written rules said ALLOW */
  newlyFlagged: number;
  /** calls this rule fires on where the hand-written rules also stopped the call */
  alsoStopped: number;
};

export type DiffCounts = { calls: number; bothAllow: number; bothStop: number; allowedBeforeStoppedNow: number; stoppedBeforeAllowedNow: number };
const zeroDiff = (): DiffCounts => ({ calls: 0, bothAllow: 0, bothStop: 0, allowedBeforeStoppedNow: 0, stoppedBeforeAllowedNow: 0 });

export type Evaluation = {
  rules: RuleStats[];
  /** all rules together against the existing checker's decision on the same call */
  diff: { all: DiffCounts; passing: DiffCounts; failing: DiffCounts };
  /** a few calls for each direction of change, so a reader can look at them */
  examples: { allowedBeforeStoppedNow: SampleRef[]; stoppedBeforeAllowedNow: SampleRef[] };
  samples: number;
};
export type SampleRef = { simId: string; msg: number; tool: string; existing: Decision; now: Decision; ruleIds: string[] };

export function evaluateRules(rules: PolicyRule[], samples: Iterable<Sample>, maxExamples = 5): Evaluation {
  const stats = new Map(rules.map((r) => [r.id, { passing: zero(), failing: zero(), newly: 0, also: 0 }]));
  const diff = { all: zeroDiff(), passing: zeroDiff(), failing: zeroDiff() };
  const examples: Evaluation["examples"] = { allowedBeforeStoppedNow: [], stoppedBeforeAllowedNow: [] };
  let n = 0;

  for (const s of samples) {
    n++;
    const facts = factsFor(s.ctx);
    const was = s.existing === "ALLOW" ? "allow" : "stop";
    for (const r of rules) {
      if (!appliesTo(r, s.ctx)) continue;
      const st = stats.get(r.id)!;
      const c = s.passing ? st.passing : st.failing;
      c.calls++;
      if (!holds(r.conditions, facts)) continue;
      c[r.severity === "BLOCK" ? "block" : r.severity === "ASK" ? "ask" : "warn"]++;
      if (r.severity !== "WARN") was === "allow" ? st.newly++ : st.also++;
    }
    const now = decide(rules.filter((r) => appliesTo(r, s.ctx)), s.ctx);
    const nowWord = now.decision === "ALLOW" ? "allow" : "stop";
    const key = was === "allow" ? (nowWord === "allow" ? "bothAllow" : "allowedBeforeStoppedNow") : nowWord === "allow" ? "stoppedBeforeAllowedNow" : "bothStop";
    for (const d of [diff.all, s.passing ? diff.passing : diff.failing]) (d.calls++, d[key]++);
    if (key === "allowedBeforeStoppedNow" || key === "stoppedBeforeAllowedNow") {
      const list = examples[key];
      if (list.length < maxExamples) list.push({ simId: s.simId, msg: s.msg, tool: s.ctx.call.name, existing: s.existing, now: now.decision, ruleIds: now.fired.map((f) => f.ruleId) });
    }
  }

  return {
    rules: rules.map((r) => {
      const st = stats.get(r.id)!;
      const rate = st.passing.calls ? (st.passing.block + st.passing.ask) / st.passing.calls : null;
      return { ruleId: r.id, passing: st.passing, failing: st.failing, passingRefusalRate: rate, flagged: rate !== null && rate >= REFUSAL_FLAG, newlyFlagged: st.newly, alsoStopped: st.also };
    }),
    diff,
    examples,
    samples: n,
  };
}
