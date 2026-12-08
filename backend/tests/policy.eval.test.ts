import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";
import type { Ctx } from "../core/context";
import { indexDb } from "../core/db";
import { Ledger } from "../core/ledger";
import { decide, evaluateRules, fires, type Sample } from "../core/policy/evaluate";
import { gateRule } from "../core/policy/gates";
import { renderRule } from "../core/policy/render";
import type { PolicyRule } from "../core/policy/types";
import { StateView } from "../core/state";
import type { Db, Message, Order } from "../core/types";
import type { Decision } from "../core/verdict";
import { loadReview, ruleHash, saveDecision } from "../lib/policy";

const order = (id: string, status: string): Order => ({
  order_id: id,
  user_id: "u_a_1",
  address: { address1: "", address2: "", city: "", country: "", state: "", zip: "" },
  items: [],
  status,
  fulfillments: [],
  payment_history: [{ transaction_type: "payment", amount: 10, payment_method_id: "credit_card_1111111" }],
});
const db: Db = {
  products: {},
  users: { u_a_1: { user_id: "u_a_1", name: { first_name: "A", last_name: "B" }, address: order("x", "").address, email: "", payment_methods: {}, orders: ["#W1111111", "#W2222222"] } },
  orders: { "#W1111111": order("#W1111111", "pending"), "#W2222222": order("#W2222222", "delivered") },
};

const ctx = (orderId: string, over: Partial<Ctx> = {}, messages: Message[] = []): Ctx => ({
  call: { id: "c", name: "cancel_pending_order", args: { order_id: orderId, reason: "no longer needed" } },
  state: new StateView(indexDb(db)),
  ledger: new Ledger(),
  messages,
  sessionUser: "u_a_1",
  priorWrites: [],
  profile: "strict",
  ...over,
});

const rule = (over: Partial<PolicyRule> = {}): PolicyRule => {
  const g = gateRule({
    id: "r1",
    tool: "cancel_pending_order",
    conditions: { all: [{ fact: "order.status", operator: "notEqual", value: "pending" }] },
    severity: "BLOCK",
    message: "Status is {order.status}.",
    clauseId: "c1",
    ...over,
  });
  if (g.status === "reject") throw new Error(JSON.stringify(g.reasons));
  return g.rule;
};

describe("evaluator", () => {
  it("fires only when the tool matches and the conditions hold", () => {
    expect(fires(rule(), ctx("#W2222222"))).toBe(true);
    expect(fires(rule(), ctx("#W1111111"))).toBe(false);
    expect(fires(rule({ tool: "return_delivered_order_items" }), ctx("#W2222222"))).toBe(false);
  });

  it("supports any, nesting, lists and unknown facts", () => {
    const r = rule({ conditions: { any: [{ fact: "order.status", operator: "in", value: ["delivered", "cancelled"] }, { all: [{ fact: "order.item_count", operator: "greaterThan", value: 9 }] }] } });
    expect(fires(r, ctx("#W2222222"))).toBe(true);
    expect(fires(r, ctx("#W1111111"))).toBe(false);
    // a fact that cannot be computed (no such order) never holds
    expect(fires(rule(), ctx("#W9999999"))).toBe(false);
  });

  it("reads session, confirmation and ledger facts", () => {
    const noUser = rule({ conditions: { all: [{ fact: "session.authenticated", operator: "equal", value: false }] } });
    expect(fires(noUser, ctx("#W1111111", { sessionUser: undefined }))).toBe(true);
    const unconfirmed = rule({ conditions: { all: [{ fact: "conversation.confirmed", operator: "equal", value: false }] }, severity: "ASK" });
    expect(fires(unconfirmed, ctx("#W1111111", {}, [{ role: "user", content: "hmm" }]))).toBe(true);
    expect(fires(unconfirmed, ctx("#W1111111", {}, [{ role: "user", content: "yes please" }]))).toBe(false);
    const unseen = rule({ conditions: { all: [{ fact: "ids.unseen_count", operator: "greaterThan", value: 0 }] } });
    expect(fires(unseen, ctx("#W1111111"))).toBe(true);
    const l = new Ledger();
    l.add(0, { role: "user", content: "order #W1111111, no longer needed" });
    expect(fires(unseen, ctx("#W1111111", { ledger: l }))).toBe(false);
  });

  it("decides BLOCK over ASK over allow, and fills message placeholders", () => {
    const ask = rule({ id: "ask", severity: "ASK" });
    const warn = rule({ id: "warn", severity: "WARN" });
    expect(decide([warn], ctx("#W2222222")).decision).toBe("ALLOW");
    expect(decide([warn, ask], ctx("#W2222222")).decision).toBe("ASK");
    const d = decide([ask, rule()], ctx("#W2222222"));
    expect(d.decision).toBe("BLOCK");
    expect(d.fired[0]!.message).toBe("Status is delivered.");
  });

  it("counts refusals on passing and failing runs and flags a rule that refuses 90 percent", () => {
    const mk = (id: string, passing: boolean, existing: Decision, orderId: string): Sample => ({ simId: id, msg: 1, passing, ctx: ctx(orderId), existing });
    const samples: Sample[] = [
      ...Array.from({ length: 9 }, (_, i) => mk(`p${i}`, true, "ALLOW", "#W2222222")),
      mk("p9", true, "ALLOW", "#W1111111"),
      mk("f1", false, "BLOCK", "#W2222222"),
      mk("f2", false, "ALLOW", "#W1111111"),
    ];
    const ev = evaluateRules([rule()], samples);
    const s = ev.rules[0]!;
    expect(s.passing).toEqual({ calls: 10, block: 9, ask: 0, warn: 0 });
    expect(s.failing).toMatchObject({ calls: 2, block: 1 });
    expect(s.passingRefusalRate).toBe(0.9);
    expect(s.flagged).toBe(true);
    expect(s.newlyFlagged).toBe(9);
    expect(s.alsoStopped).toBe(1);
    expect(ev.diff.all).toMatchObject({ calls: 12, allowedBeforeStoppedNow: 9, bothStop: 1, bothAllow: 2, stoppedBeforeAllowedNow: 0 });
    expect(ev.diff.failing.bothStop).toBe(1);
  });

  it("reports calls the old rules stopped that the new rules allow", () => {
    const s: Sample = { simId: "x", msg: 2, passing: true, ctx: ctx("#W1111111"), existing: "BLOCK" };
    const ev = evaluateRules([rule()], [s]);
    expect(ev.diff.all.stoppedBeforeAllowedNow).toBe(1);
    expect(ev.examples.stoppedBeforeAllowedNow[0]).toMatchObject({ simId: "x", existing: "BLOCK", now: "ALLOW" });
    expect(ev.rules[0]!.flagged).toBe(false);
  });
});

describe("plain English", () => {
  it("renders from a template", () => {
    expect(renderRule(rule())).toBe('Stop the call when cancelling a pending order and the order status is not "pending".');
    const two = rule({ tool: ["return_delivered_order_items", "exchange_delivered_order_items"], severity: "ASK", conditions: { any: [{ fact: "conversation.confirmed", operator: "equal", value: false }, { fact: "arg.item_ids.count", operator: "equal", value: 0 }] } });
    expect(renderRule(two)).toBe("Ask the customer first when returning items of a delivered order or exchanging items of a delivered order and the customer's last message is not a yes or the number of items named is 0.");
  });
});

describe("review log", () => {
  it("versions every decision, keeps the latest per rule and hashes the rule", () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "policy-"));
    expect(loadReview(dir)).toEqual({ version: 0, entries: [] });
    const r = rule();
    saveDecision(r, "approved", dir);
    const f = saveDecision(r, "rejected", dir);
    expect(f.version).toBe(2);
    expect(f.entries).toHaveLength(1);
    expect(f.entries[0]).toMatchObject({ ruleId: "r1", clauseId: "c1", decision: "rejected", hash: ruleHash(r), promptVersion: "policy-draft-v1" });
    expect(loadReview(dir)).toEqual(f);
  });
});
