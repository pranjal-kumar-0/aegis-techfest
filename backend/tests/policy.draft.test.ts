import { describe, expect, it } from "vitest";
import type { Clause } from "../core/policy/clauses";
import { draftAll, draftClause, parseRun, ruleKey, systemPrompt, vote, type Complete, type DraftRecord } from "../core/policy/draft";

const clause = (id: string): Clause => ({ id, section: "S", kind: "sentence", text: `text ${id}`, line: 1 });
const rule = (order: "a" | "b", message = "m") =>
  JSON.stringify({
    tool: "cancel_pending_order",
    severity: "BLOCK",
    message,
    conditions: { all: order === "a" ? [{ fact: "order.status", operator: "notEqual", value: "pending" }, { fact: "record.exists", operator: "equal", value: true }] : [{ fact: "record.exists", operator: "equal", value: true }, { fact: "order.status", operator: "notEqual", value: "pending" }] },
  });
const other = JSON.stringify({ tool: "cancel_pending_order", severity: "ASK", conditions: { all: [{ fact: "record.exists", operator: "equal", value: false }] }, message: "x" });
const none = JSON.stringify({ no_rule: true, reason: "about tone" });

const fake = (texts: string[]): Complete => {
  let i = 0;
  return async () => ({ text: texts[i++ % texts.length]! });
};

describe("drafting", () => {
  it("treats the same rule in another order or wording as one vote", () => {
    expect(ruleKey(JSON.parse(rule("a", "one")))).toBe(ruleKey(JSON.parse(rule("b", "two"))));
    expect(ruleKey(JSON.parse(rule("a")))).not.toBe(ruleKey(JSON.parse(other)));
  });

  it("parses fenced JSON, no_rule and junk", () => {
    expect(parseRun("```json\n" + none + "\n```").outcome).toBe("no_rule");
    expect(parseRun(rule("a")).outcome).toBe("rule");
    expect(parseRun("sorry").outcome).toBe("invalid");
    expect(parseRun("[1]").outcome).toBe("invalid");
  });

  it("keeps the majority rule and assigns ids in code", async () => {
    const d = (await draftClause(clause("c1"), fake([rule("a"), rule("b"), other])))!;
    expect(d.status).toBe("rule");
    expect(d.votes).toMatchObject({ rule: 3, agree: 2 });
    expect(d.rule).toMatchObject({ id: "rule-c1", clauseId: "c1" });
  });

  it("keeps a majority no_rule with its reason", async () => {
    const d = (await draftClause(clause("c1"), fake([none, none, rule("a")])))!;
    expect(d).toMatchObject({ status: "no_rule", reason: "about tone" });
  });

  it("marks the clause unstable when no outcome has a majority", () => {
    const runs = [parseRun(rule("a")), parseRun(other), parseRun(none)];
    expect(vote(clause("c1"), runs).status).toBe("unstable");
    expect(vote(clause("c1"), [parseRun("x"), parseRun("y"), parseRun(none)]).status).toBe("unstable");
  });

  it("varies the prompt across runs", () => {
    expect(systemPrompt(0)).not.toBe(systemPrompt(1));
  });

  it("resumes from existing drafts and stops after 3 failures in a row", async () => {
    const cs = ["a", "b", "c", "d", "e"].map(clause);
    let calls = 0;
    const failing: Complete = async () => {
      calls++;
      throw new Error("rate limit");
    };
    const saved: DraftRecord[][] = [];
    const first = await draftAll(cs, [], fake([none]), (d) => saved.push(d), { limit: 2 });
    expect(first.drafts).toHaveLength(2);
    expect(saved).toHaveLength(2);

    const second = await draftAll(cs, first.drafts, failing, () => {});
    expect(second.progress).toMatchObject({ skipped: 2, done: 0, stoppedEarly: true });
    expect(calls).toBe(3);
    expect(second.drafts).toHaveLength(2);
  });

  it("redrafts a clause whose text changed", async () => {
    const first = await draftAll([clause("a")], [], fake([none]), () => {});
    const changed = { ...clause("a"), text: "different" };
    const again = await draftAll([changed], first.drafts, fake([none]), () => {});
    expect(again.progress.done).toBe(1);
  });
});
