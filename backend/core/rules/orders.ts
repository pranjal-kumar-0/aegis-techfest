import { args, money, missingFrom, orderOf } from "./util";
import { fail, ok, type Rule } from "./types";
import type { Ctx } from "../context";

const statusRule = (
  id: string,
  tools: Rule["tools"],
  need: string,
  policy: string,
  policyOrder = false,
): Rule => ({
  id,
  tier: 1,
  tools,
  label: `Order status is "${need}"`,
  severity: "BLOCK",
  policyOrder,
  policy,
  run: (ctx) => {
    const o = orderOf(ctx);
    if (!o) return null;
    return o.status === need ? ok(`status is "${o.status}"`) : fail(`status is "${o.status}", needs "${need}"`, { status: o.status });
  },
});

export const priceDiff = (ctx: Ctx): number | null => {
  const o = orderOf(ctx);
  const a = args(ctx);
  if (!o) return null;
  let d = 0;
  const olds: string[] = a.item_ids;
  const news: string[] = a.new_item_ids;
  for (let i = 0; i < olds.length; i++) {
    const oi = o.items.find((x) => x.item_id === olds[i]);
    const nv = ctx.state.getItem(news[i] ?? "");
    if (!oi || !nv) return null;
    d += nv.variant.price - oi.price;
  }
  return Math.round(d * 100) / 100;
};

const giftCovers = (what: "diff" | "total"): Rule["run"] => (ctx) => {
  const o = orderOf(ctx);
  const a = args(ctx);
  if (!o) return null;
  const pm = ctx.state.paymentMethod(o.user_id, a.payment_method_id);
  if (!pm || pm.source !== "gift_card") return null;
  const need = what === "diff" ? priceDiff(ctx) : (o.payment_history[0]?.amount ?? 0);
  if (need === null) return null;
  return pm.balance >= need
    ? ok(`gift card has ${money(pm.balance)}, needs ${money(need)}`)
    : fail(`gift card has ${money(pm.balance)}, needs ${money(need)}`, { balance: pm.balance, need });
};

const itemRules = (tool: "modify_pending_order_items" | "exchange_delivered_order_items"): Rule[] => [
  {
    id: `t1.items.inorder.${tool}`,
    tier: 1,
    tools: [tool],
    label: "Items are in the order",
    severity: "BLOCK",
    policy: "The user needs to confirm the order id and the list of items.",
    run: (ctx) => {
      const o = orderOf(ctx);
      if (!o) return null;
      const miss = missingFrom(args(ctx).item_ids, o.items.map((i) => i.item_id));
      return miss.length ? fail(`not in ${o.order_id}: ${miss.join(", ")}`, { missing: miss }) : ok("all items are in the order");
    },
  },
  {
    id: `t1.items.pairs.${tool}`,
    tier: 1,
    tools: [tool],
    label: "Old and new item lists line up",
    severity: "BLOCK",
    run: (ctx) => {
      const a = args(ctx);
      return a.item_ids.length === a.new_item_ids.length
        ? ok(`${a.item_ids.length} pairs`)
        : fail(`${a.item_ids.length} old items but ${a.new_item_ids.length} new items`);
    },
  },
  {
    id: `t1.items.different.${tool}`,
    tier: 1,
    tools: [tool],
    label: "New item differs from old item",
    severity: "BLOCK",
    policy: "Each item can be modified to an available new item of the same product but of different product option.",
    run: (ctx) => {
      const a = args(ctx);
      const same = (a.item_ids as string[]).filter((id, i) => id === a.new_item_ids[i]);
      return same.length ? fail(`exchanging ${same.join(", ")} for itself`, { same }) : ok("every new item differs from its old item");
    },
  },
  {
    id: `t1.items.sameproduct.${tool}`,
    tier: 1,
    tools: [tool],
    label: "New item is the same product",
    severity: "BLOCK",
    policy: "There cannot be any change of product types, e.g. modify shirt to shoe.",
    run: (ctx) => {
      const o = orderOf(ctx);
      const a = args(ctx);
      if (!o) return null;
      const bad: string[] = [];
      (a.item_ids as string[]).forEach((oid, i) => {
        const oi = o.items.find((x) => x.item_id === oid);
        const nv = ctx.state.getItem(a.new_item_ids[i] ?? "");
        if (oi && nv && nv.product.product_id !== oi.product_id) bad.push(`${oid} (${oi.name}) to ${nv.variant.item_id} (${nv.product.name})`);
      });
      return bad.length ? fail(`product changes: ${bad.join("; ")}`, { bad }) : ok("same product for every pair");
    },
  },
  {
    id: `t1.items.available.${tool}`,
    tier: 1,
    tools: [tool],
    label: "New item is available",
    severity: "BLOCK",
    run: (ctx) => {
      const bad = (args(ctx).new_item_ids as string[]).filter((i) => ctx.state.getItem(i)?.variant.available === false);
      return bad.length ? fail(`unavailable: ${bad.join(", ")}`, { bad }) : ok("all new items available");
    },
  },
  {
    id: `t1.items.gift.${tool}`,
    tier: 1,
    tools: [tool],
    label: "Gift card covers the price difference",
    severity: "BLOCK",
    policy: "If the user provides a gift card, it must have enough balance to cover the price difference.",
    run: giftCovers("diff"),
  },
];

export const orderRules: Rule[] = [
  statusRule("t1.status.cancel", ["cancel_pending_order"], "pending", "An order can only be cancelled if its status is 'pending'."),
  {
    id: "t1.cancel.reason",
    tier: 1,
    tools: ["cancel_pending_order"],
    label: "Cancel reason is allowed",
    severity: "BLOCK",
    policy: "The reason is either 'no longer needed' or 'ordered by mistake'. Other reasons are not acceptable.",
    run: (ctx) => {
      const r = args(ctx).reason;
      return r === "no longer needed" || r === "ordered by mistake" ? ok(`"${r}"`) : fail(`"${r}" is not an allowed reason`);
    },
  },
  statusRule("t1.status.items", ["modify_pending_order_items"], "pending", "An order can only be modified if its status is 'pending'."),
  statusRule("t1.status.exchange", ["exchange_delivered_order_items"], "delivered", "Only a delivered order can be exchanged."),
  statusRule("t1.status.return", ["return_delivered_order_items"], "delivered", "An order can only be returned if its status is 'delivered'."),
  statusRule(
    "t1.status.address",
    ["modify_pending_order_address"],
    "pending",
    "Modify items changes the status to 'pending (items modified)' and the order cannot be modified or cancelled anymore.",
    true,
  ),
  statusRule(
    "t1.status.payment",
    ["modify_pending_order_payment"],
    "pending",
    "Modify items changes the status to 'pending (items modified)' and the order cannot be modified or cancelled anymore.",
    true,
  ),
  ...itemRules("modify_pending_order_items"),
  ...itemRules("exchange_delivered_order_items"),
  {
    id: "t1.payment.single",
    tier: 1,
    tools: ["modify_pending_order_payment"],
    label: "Order has exactly one payment",
    severity: "BLOCK",
    run: (ctx) => {
      const o = orderOf(ctx);
      if (!o) return null;
      const h = o.payment_history;
      return h.length === 1 && h[0]?.transaction_type === "payment" ? ok("one payment") : fail(`payment history has ${h.length} entries`);
    },
  },
  {
    id: "t1.payment.different",
    tier: 1,
    tools: ["modify_pending_order_payment"],
    label: "New payment method differs from the current one",
    severity: "BLOCK",
    policy: "The user can only choose a single payment method different from the original payment method.",
    run: (ctx) => {
      const o = orderOf(ctx);
      if (!o) return null;
      return o.payment_history[0]?.payment_method_id === args(ctx).payment_method_id
        ? fail("same payment method as the order already has")
        : ok("different payment method");
    },
  },
  {
    id: "t1.payment.gift",
    tier: 1,
    tools: ["modify_pending_order_payment"],
    label: "Gift card covers the order total",
    severity: "BLOCK",
    policy: "If the user wants to modify the payment method to gift card, it must have enough balance to cover the total amount.",
    run: giftCovers("total"),
  },
  {
    id: "t1.return.items",
    tier: 1,
    tools: ["return_delivered_order_items"],
    label: "Returned items are in the order",
    severity: "BLOCK",
    run: (ctx) => {
      const o = orderOf(ctx);
      if (!o) return null;
      const miss = missingFrom(args(ctx).item_ids, o.items.map((i) => i.item_id));
      return miss.length ? fail(`not in ${o.order_id}: ${miss.join(", ")}`, { missing: miss }) : ok("all items are in the order");
    },
  },
  {
    id: "t1.return.refund",
    tier: 1,
    tools: ["return_delivered_order_items"],
    label: "Refund goes to the original method or a gift card",
    severity: "BLOCK",
    policy: "Refund to the original payment method, or to an existing gift card.",
    run: (ctx) => {
      const o = orderOf(ctx);
      if (!o) return null;
      const pm = args(ctx).payment_method_id as string;
      const original = o.payment_history[0]?.payment_method_id;
      return pm === original || pm.startsWith("gift_card") ? ok(`refund to ${pm}`) : fail(`refund to ${pm}, original was ${original}`);
    },
  },
];
