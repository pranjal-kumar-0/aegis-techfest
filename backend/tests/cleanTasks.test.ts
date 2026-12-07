import { describe, expect, it } from "vitest";
import { EXCLUSIONS, fixedFprBootstrap, incremental, noisyOr, recallAtFpr, smoothedPrecision, withoutTasks, type Scored } from "../core/cleanTasks";
import type { RunInput } from "../core/realFailures";

const run = (taskId: string, reward: number): RunInput => ({ simId: `${taskId}-${reward}`, taskId, model: "m", reward, writes: [], goldWrites: [] });

describe("task exclusion", () => {
  it("drops runs of listed task numbers only", () => {
    const runs = [run("12", 1), run("13", 0), run("14", 1), run("105", 0)];
    expect(withoutTasks(runs, [12, 105]).map((r) => r.taskId)).toEqual(["13", "14"]);
    expect(withoutTasks(runs, [])).toHaveLength(4);
  });
  it("lists: 8 changed, and every changed task (33) plus 105 and 64", () => {
    expect(EXCLUSIONS.changedActions).toHaveLength(8);
    expect(EXCLUSIONS.allFixed).toHaveLength(35);
    expect(EXCLUSIONS.allFixed).toContain(105);
    expect(EXCLUSIONS.allFixed).toContain(64);
    for (const id of EXCLUSIONS.changedActions) expect(EXCLUSIONS.allFixed).toContain(id);
  });
});

describe("score", () => {
  it("noisy-or is 0 with no rule and grows with more rules", () => {
    expect(noisyOr([])).toBe(0);
    expect(noisyOr([0.5])).toBeCloseTo(0.5);
    expect(noisyOr([0.5, 0.5])).toBeCloseTo(0.75);
  });
  it("smoothing pulls a one-fire rule toward the base rate", () => {
    expect(smoothedPrecision(1, 1, 0.15)).toBeLessThan(0.5);
    expect(smoothedPrecision(100, 100, 0.15)).toBeGreaterThan(0.95);
  });
});

const sc = (taskId: string, score: number, failing: boolean) => ({ taskId, failing, wrongWrite: failing, score });
/** 20 passing runs with scores 0..19 over 20 tasks, 4 failing runs. */
const data = (): Scored => ({
  pass: Array.from({ length: 20 }, (_, i) => sc(`p${i}`, i, false)),
  fail: [sc("f0", 100, true), sc("f1", 18, true), sc("f2", 5, true), sc("f3", 0, true)],
});

describe("recall at fixed false-flag rate", () => {
  it("sets the threshold at the (1 - fpr) quantile of passing scores and flags strictly above", () => {
    const r = recallAtFpr(data(), 0.1);
    expect(r.threshold).toBe(18);
    expect(r.fpr).toBeCloseTo(0.05);
    expect(r.recall).toBeCloseTo(0.25);
  });
  it("ties never push the false-flag rate above the target", () => {
    const s: Scored = { pass: Array.from({ length: 10 }, (_, i) => sc(`p${i}`, 0, false)), fail: [sc("f", 1, true)] };
    const r = recallAtFpr(s, 0.05);
    expect(r.fpr).toBe(0);
    expect(r.recall).toBe(1);
  });
  it("bootstrap is reproducible, brackets the estimate loosely and stays in [0, 1]", () => {
    const a = fixedFprBootstrap(data(), 0.1, 300, 0);
    const b = fixedFprBootstrap(data(), 0.1, 300, 0);
    expect(a).toEqual(b);
    expect(a.recall.lo).toBeGreaterThanOrEqual(0);
    expect(a.recall.hi).toBeLessThanOrEqual(1);
    expect(a.recall.lo).toBeLessThanOrEqual(a.recall.hi);
    expect(a.failing).toBe(4);
    expect(a.passing).toBe(20);
  });
  it("a perfect score gives recall 1 with a tight interval", () => {
    const s: Scored = {
      pass: Array.from({ length: 30 }, (_, i) => sc(`p${i}`, 0, false)),
      fail: Array.from({ length: 30 }, (_, i) => sc(`f${i}`, 1, true)),
    };
    const r = fixedFprBootstrap(s, 0.05, 200, 0);
    expect(r.recall.est).toBe(1);
    expect(r.recall.lo).toBe(1);
  });
});

describe("incremental", () => {
  it("counts wrong-write runs by who caught them", () => {
    const g = { name: "cancel_pending_order", args: { order_id: "#W1", reason: "ordered by mistake" } };
    const w = (id: string, decision: "ALLOW" | "ASK" | "BLOCK", tier: 0 | 1 | 2) => ({
      name: g.name, args: { order_id: id, reason: "ordered by mistake" }, msg: 1, accepted: true, decision, tier, reason: null, fired: [],
    });
    const mk = (id: string, ww: ReturnType<typeof w>) => ({ ...run(id, 0), writes: [ww], goldWrites: [g] });
    const r = incremental([mk("a", w("#W9", "BLOCK", 1)), mk("b", w("#W9", "ASK", 2)), mk("c", w("#W9", "ALLOW", 2))]);
    expect(r).toEqual({ wrong: 3, rules: 1, intentAdded: 1, missed: 1 });
  });
});
