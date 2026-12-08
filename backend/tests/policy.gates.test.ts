import { describe, expect, it } from "vitest";
import { flagContradictions, gateRule } from "../core/policy/gates";
import type { GateResult, PolicyRule, Rejection } from "../core/policy/types";

const base = (over: Record<string, unknown> = {}) => ({
  id: "r1",
  tool: "cancel_pending_order",
  conditions: { all: [{ fact: "order.status", operator: "notEqual", value: "pending" }] },
  severity: "BLOCK",
  message: "Only pending orders can be cancelled.",
  clauseId: "c1",
  ...over,
});
const codes = (raw: unknown): Rejection["code"][] => {
  const g = gateRule(raw);
  return g.status === "reject" ? g.reasons.map((r) => r.code) : [];
};

describe("static gates", () => {
  it("accepts a well formed rule", () => {
    expect(gateRule(base()).status).toBe("pass");
    expect(gateRule(base({ tool: ["cancel_pending_order", "return_delivered_order_items"] })).status).toBe("pass");
  });

  it("rejects bad structure (schema)", () => {
    expect(codes({ tool: "cancel_pending_order" })).toContain("schema");
    expect(codes(base({ severity: "MAYBE" }))).toContain("schema");
    expect(codes(base({ extra: 1 }))).toContain("schema");
  });

  it("rejects an unknown tool", () => {
    expect(codes(base({ tool: "refund_order" }))).toContain("unknown_tool");
  });

  it("rejects unscoped wildcards and empty conditions", () => {
    expect(codes(base({ tool: "*" }))).toContain("unscoped");
    expect(codes(base({ tool: ["all"] }))).toContain("unscoped");
    expect(codes(base({ conditions: { all: [] } }))).toContain("unscoped");
  });

  it("rejects an unknown fact", () => {
    expect(codes(base({ conditions: { all: [{ fact: "order.colour", operator: "equal", value: "red" }] } }))).toContain("unknown_fact");
    expect(codes(base({ message: "see {order.colour}" }))).toContain("unknown_fact");
  });

  it("rejects an unknown operator, or one that does not fit the fact type", () => {
    expect(codes(base({ conditions: { all: [{ fact: "order.status", operator: "like", value: "pending" }] } }))).toContain("unknown_operator");
    expect(codes(base({ conditions: { all: [{ fact: "order.status", operator: "greaterThan", value: "pending" }] } }))).toContain("unknown_operator");
  });

  it("rejects values of the wrong type or outside a closed set", () => {
    expect(codes(base({ conditions: { all: [{ fact: "order.status", operator: "equal", value: "shipped" }] } }))).toContain("bad_value");
    expect(codes(base({ conditions: { all: [{ fact: "order.item_count", operator: "greaterThan", value: "3" }] } }))).toContain("bad_value");
    expect(codes(base({ conditions: { all: [{ fact: "order.status", operator: "in", value: "pending" }] } }))).toContain("bad_value");
  });

  it("rejects a rule that reads arguments its tool lacks", () => {
    const r = base({ tool: "modify_user_address", conditions: { all: [{ fact: "order.status", operator: "equal", value: "pending" }] } });
    expect(codes(r)).toContain("missing_argument");
    expect(codes(base({ conditions: { all: [{ fact: "arg.item_ids.count", operator: "equal", value: 0 }] } }))).toContain("missing_argument");
  });

  it("rejects a rule that blocks the tool that would create its own precondition", () => {
    const r = base({ tool: "cancel_pending_order", conditions: { all: [{ fact: "order.status", operator: "notEqual", value: "cancelled" }] } });
    expect(codes(r)).toContain("self_defeating");
    // the same status condition on a tool that does not create it is fine
    expect(gateRule(base({ tool: "return_delivered_order_items", conditions: r.conditions })).status).toBe("pass");
    // a warning cannot lock the tool
    expect(gateRule({ ...r, severity: "WARN" }).status).toBe("pass");
  });

  it("rejects conditions that cannot hold together", () => {
    const both = { all: [{ fact: "order.status", operator: "equal", value: "pending" }, { fact: "order.status", operator: "equal", value: "delivered" }] };
    expect(codes(base({ conditions: both }))).toContain("unsatisfiable");
    const range = { all: [{ fact: "order.item_count", operator: "greaterThan", value: 5 }, { fact: "order.item_count", operator: "lessThan", value: 2 }] };
    expect(codes(base({ conditions: range }))).toContain("unsatisfiable");
  });

  it("records a reason for every rejection", () => {
    const g = gateRule(base({ tool: "nope", conditions: { all: [{ fact: "x", operator: "y", value: 1 }] } }));
    expect(g.status).toBe("reject");
    if (g.status === "reject") expect(g.reasons.every((r) => r.detail.length > 0)).toBe(true);
  });

  it("flags contradictions on the same tool without rejecting", () => {
    const pass = (o: Record<string, unknown>): GateResult => gateRule(base(o));
    const a = pass({ id: "a" });
    const b = pass({ id: "b", severity: "WARN" });
    const flagged = flagContradictions([a, b]);
    expect(flagged.map((g) => g.status)).toEqual(["flag", "flag"]);

    const eq = pass({ id: "c", conditions: { all: [{ fact: "order.status", operator: "equal", value: "pending" }] } });
    const ne = pass({ id: "d", conditions: { all: [{ fact: "order.status", operator: "notEqual", value: "pending" }] } });
    const pair = flagContradictions([eq, ne]);
    expect(pair.every((g) => g.status === "flag")).toBe(true);

    const other = pass({ id: "e", tool: "return_delivered_order_items" });
    expect(flagContradictions([a, other]).map((g) => g.status)).toEqual(["pass", "pass"]);
    const rules = flagContradictions([a, b]).flatMap((g) => (g.status === "reject" ? [] : [g.rule as PolicyRule]));
    expect(rules).toHaveLength(2);
  });
});
