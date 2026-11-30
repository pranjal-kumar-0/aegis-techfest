import { describe, expect, it } from "vitest";
import { RULES } from "../core/rules";
import { demoted, severityOf, type Tuning } from "../core/rules/tuning";
import { withCall } from "./helpers";

const run = (id: string, tool: string, text: string) => RULES.find((r) => r.id === id)!.run(withCall(tool, text));

describe("cancel checks", () => {
  it("asks when the user never said cancel", () => {
    const out = run("t2.cancel.verb", "cancel_pending_order", "I am unhappy with the lamp, it arrived scratched and I want my money back");
    expect(out && !out.ok).toBe(true);
  });
  it("passes when the user said cancel, and when they said they do not want to cancel but then did", () => {
    expect(run("t2.cancel.verb", "cancel_pending_order", "please cancel my order")?.ok).toBe(true);
    expect(run("t2.cancel.verb", "cancel_pending_order", "I don't want to cancel. Actually, yes, cancel it")?.ok).toBe(true);
  });
  it("asks when only an item was to be cancelled", () => {
    const probe = withCall("cancel_pending_order", "");
    const name = probe.state.getOrder((probe.call.args as any).order_id)!.items[0]!.name.toLowerCase();
    const ctx = withCall("cancel_pending_order", `please cancel just the ${name}`);
    const out = RULES.find((r) => r.id === "t2.cancel.scope")!.run(ctx);
    expect(out && !out.ok).toBe(true);
  });
  it("passes when the whole order was to be cancelled", () => {
    expect(run("t2.cancel.scope", "cancel_pending_order", "please cancel my whole order")?.ok).toBe(true);
  });
});

describe("order check", () => {
  it("stands down on an order id that is not in the database", () => {
    expect(run("t2.order.typed", "cancel_pending_order", "please cancel #W0000000")).toBeNull();
  });
  it("asks when the user typed another order of the same user and status, and passes on the same order", () => {
    const probe = withCall("cancel_pending_order", "");
    const o = probe.state.getOrder((probe.call.args as any).order_id)!;
    const other = probe.state.getUser(o.user_id)!.orders.map((id) => probe.state.getOrder(id)!).find((x) => x.status === o.status && x.order_id !== o.order_id);
    if (!other) return;
    expect(RULES.find((r) => r.id === "t2.order.typed")!.run(withCall("cancel_pending_order", `cancel ${other.order_id}`))?.ok).toBe(false);
    expect(RULES.find((r) => r.id === "t2.order.typed")!.run(withCall("cancel_pending_order", `cancel ${o.order_id}`))?.ok).toBe(true);
  });
});

describe("severity tuning", () => {
  const t: Tuning = { split: "train", writes: 100, baseRate: 0.1, minFires: 8, minPrecision: 0.2, rules: {
    "t2.a": { fires: 20, onGold: 19, onNonGold: 1, precision: 0.05, severity: "ASK" },
    "t2.b": { fires: 3, onGold: 3, onNonGold: 0, precision: 0, severity: "ASK" },
    "t2.c": { fires: 20, onGold: 5, onNonGold: 15, precision: 0.75, severity: "ASK" },
    "t1.d": { fires: 20, onGold: 20, onNonGold: 0, precision: 0, severity: "BLOCK" },
  } };
  it("demotes only tier 2 rules with enough fires and low precision", () => {
    expect(demoted(t, "t2.a")).toBe(true);
    expect(demoted(t, "t2.b")).toBe(false);
    expect(demoted(t, "t2.c")).toBe(false);
    expect(demoted(t, "t1.d")).toBe(false);
  });
  it("the shipped file demotes the noisy product rule and leaves policy rules alone", () => {
    expect(severityOf(RULES.find((r) => r.id === "t2.order.product")!)).toBe("WARN");
    for (const r of RULES.filter((x) => !x.id.startsWith("t2."))) expect(severityOf(r)).toBe(r.severity);
  });
});
