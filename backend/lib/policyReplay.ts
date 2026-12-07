/** Replay every recorded write call and score policy rules against it. Reuses the checker's replay. */
import { replay } from "../core/replay";
import { verify } from "../core/verify";
import { evaluateRules, type Evaluation, type Sample } from "../core/policy/evaluate";
import type { PolicyRule } from "../core/policy/types";
import { loadDb, loadIndex, loadTraj } from "./data";
import { ruleHash } from "./policy";

/** Same profile as `npm run eval`. A run passes when its benchmark reward is 1. */
export function* samples(): Generator<Sample> {
  const base = loadDb();
  for (const e of loadIndex()) {
    for (const s of replay(loadTraj(e.id), base, "strict")) {
      yield { simId: e.id, msg: s.msg, passing: e.reward >= 1, ctx: s.ctx, existing: verify(s.ctx).decision };
    }
  }
}

const memo = new Map<string, Evaluation>();

/** Evaluation for a rule set, kept in memory by the hash of the set. Replay takes a few seconds. */
export function evaluateSet(rules: PolicyRule[]): Evaluation {
  const key = rules.map(ruleHash).sort().join(",");
  let ev = memo.get(key);
  if (!ev) {
    ev = evaluateRules(rules, samples());
    memo.set(key, ev);
  }
  return ev;
}
