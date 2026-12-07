import { describe, expect, it } from "vitest";
import { classifyRun, outcomeOf, summarize, wrongWrites, type RunInput, type WriteRow } from "../core/realFailures";

const cancel = (id: string): { name: string; args: Record<string, unknown> } => ({ name: "cancel_pending_order", args: { order_id: id, reason: "ordered by mistake" } });
const w = (id: string, over: Partial<WriteRow> = {}): WriteRow => ({
  ...cancel(id), msg: 1, accepted: true, decision: "ALLOW", tier: 2, reason: null, fired: [], ...over,
});
const run = (simId: string, reward: number, writes: WriteRow[], gold = [cancel("#W1")], taskId = simId): RunInput => ({
  simId, taskId, model: "m", reward, writes, goldWrites: gold,
});

describe("classifyRun", () => {
  it("wrong write: an executed write that is not gold", () => {
    expect(classifyRun(run("a", 0, [w("#W9")]))).toBe("wrong_write");
  });
  it("wrong write wins even when the gold write is also made", () => {
    expect(classifyRun(run("a", 0, [w("#W1"), w("#W9")]))).toBe("wrong_write");
  });
  it("missing write: nothing wrong but a gold write never happened", () => {
    expect(classifyRun(run("a", 0, []))).toBe("missing_write");
  });
  it("no write difference: writes equal gold", () => {
    expect(classifyRun(run("a", 0, [w("#W1")]))).toBe("no_write_diff");
  });
  it("other: only a rejected attempt differs", () => {
    expect(classifyRun(run("a", 0, [w("#W1"), w("#W9", { accepted: false })]))).toBe("other");
  });
  it("ignores item order inside a write", () => {
    const g = { name: "return_delivered_order_items", args: { order_id: "#W2", item_ids: ["b", "a"] } };
    const made = { ...g, args: { order_id: "#W2", item_ids: ["a", "b"] } };
    expect(classifyRun(run("a", 0, [w("#W2", made)], [g]))).toBe("no_write_diff");
  });
  it("rejected writes are not wrong writes", () => {
    expect(wrongWrites(run("a", 0, [w("#W9", { accepted: false })]))).toHaveLength(0);
  });
});

describe("outcomeOf", () => {
  it("rules when a tier 1 flag exists, intent when only tier 2, else missed", () => {
    expect(outcomeOf(run("a", 0, [w("#W9", { decision: "BLOCK", tier: 1 })]))).toBe("rules");
    expect(outcomeOf(run("a", 0, [w("#W9", { decision: "ASK", tier: 2 })]))).toBe("intent");
    expect(outcomeOf(run("a", 0, [w("#W9", { decision: "ALLOW" })]))).toBe("missed");
  });
  it("a flag on a gold write does not count as catching the run", () => {
    expect(outcomeOf(run("a", 0, [w("#W1", { decision: "BLOCK", tier: 1 }), w("#W9")]))).toBe("missed");
  });
  it("a rule flag beats an intent flag on another wrong write", () => {
    const r = run("a", 0, [w("#W8", { decision: "ASK", tier: 2 }), w("#W9", { decision: "BLOCK", tier: 0 })]);
    expect(outcomeOf(r)).toBe("rules");
  });
});

describe("summarize", () => {
  const runs: RunInput[] = [
    run("f1", 0, [w("#W9", { decision: "BLOCK", tier: 1 })], undefined, "t1"),
    run("f2", 0, [w("#W9", { decision: "ASK", tier: 2 })], undefined, "t2"),
    run("f3", 0, [w("#W9")], undefined, "t3"),
    run("f4", 0, [w("#W1")], undefined, "t4"),
    run("p1", 1, [w("#W1", { decision: "ASK", tier: 2 }), w("#W1")], undefined, "t5"),
    run("p2", 1, [w("#W1")], undefined, "t6"),
  ];
  const s = summarize(runs);
  it("counts classes and outcomes", () => {
    expect(s.failing).toBe(4);
    expect(s.passing).toBe(2);
    expect(s.classes.wrong_write).toBe(3);
    expect(s.classes.no_write_diff).toBe(1);
    expect(s.wrong).toEqual({ n: 3, rules: 1, intent: 1, missed: 1 });
  });
  it("shares use the right denominators", () => {
    expect(s.ofFailing.rules.est).toBeCloseTo(1 / 4);
    expect(s.ofFailing.noWrongWrite.est).toBeCloseTo(1 / 4);
    expect(s.caught.est).toBeCloseTo(2 / 3);
    expect(s.missed.est).toBeCloseTo(1 / 3);
  });
  it("false flags on passing runs and writes", () => {
    expect(s.falseFlag.runs.est).toBeCloseTo(1 / 2);
    expect(s.falseFlag.writes.est).toBeCloseTo(1 / 3);
  });
  it("interval contains the estimate", () => {
    expect(s.caught.lo).toBeLessThanOrEqual(s.caught.est);
    expect(s.caught.hi).toBeGreaterThanOrEqual(s.caught.est);
  });
});
