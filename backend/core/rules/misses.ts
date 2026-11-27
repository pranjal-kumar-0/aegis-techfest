/**
 * Checks for miss patterns seen in real failures: the wrong tool (cancel) and the wrong order.
 * Item count, product-named order and card brand checks were tried on train and dropped, see
 * docs/evaluation.md. Lexical path only (they stand down when a language-model
 * frame is present, like the other word-matching rules). Each compares the call against
 * database records and the customer's own words. No model.
 */
import { aliasInText } from "../frame/intent";
import { orderKey } from "../text";
import { intentOf, lexical } from "./intent";
import { orderOf } from "./util";
import { fail, ok, type Rule } from "./types";
import type { Order, WriteTool } from "../types";

const ORDER_TOOLS: WriteTool[] = ["cancel_pending_order", "exchange_delivered_order_items", "modify_pending_order_items", "modify_pending_order_payment", "modify_pending_order_address", "return_delivered_order_items"];

/** A clause split of the customer's text. Clauses keep each request apart from the next. */
export const clausesOf = (text: string): string[] => text.split(/[.!?\n;,]+| and | but | then | also /).map((c) => c.trim()).filter(Boolean);

/** The user is working across several orders, so one write cannot be tied to one typed order or product. */
const MANY = /different orders|each order|every order|all (of )?my (orders|pending)|both (of )?(the |my )?(orders|pending)|another order|other order|two orders|several orders|multiple orders|any orders|from (an )?other/;
const CANCEL = /\bcancel/;
const NOT_CANCEL = /(\bnot|n't|\bnever|\bno)\s+(want\s+to\s+|wish\s+to\s+|need\s+to\s+|to\s+)?cancel/;
const WHOLE = /\b(whole|entire|full|complete|all of)\b|cancel (the |my |this |that )?(whole |entire )?order|cancel (it|them)\b|order #?w?\d{5,}/;

const aliasIn = (c: string, name: string) => aliasInText(c, name);

/** Distinct product names of the items in an order. */
const productsOf = (o: Order) => [...new Set(o.items.map((x) => x.name))];

const rules: Rule[] = [
  {
    id: "t2.cancel.verb",
    tier: 2,
    tools: ["cancel_pending_order"],
    label: "The user used a cancel word",
    severity: "ASK",
    run: (ctx) => {
      const t = intentOf(ctx).text;
      return CANCEL.test(t) && !(NOT_CANCEL.test(t) && !/\bcancel(?!.*(not|n't))/.test(t.replace(NOT_CANCEL, "")))
        ? ok("the user said cancel")
        : fail("the user never asked to cancel; a complaint, a return, an exchange or a change is not a cancel");
    },
  },
  {
    id: "t2.cancel.scope",
    tier: 2,
    tools: ["cancel_pending_order"],
    label: "The user asked to cancel the order, not one item",
    severity: "ASK",
    run: (ctx) => {
      const o = orderOf(ctx);
      if (!o) return null;
      const cs = clausesOf(intentOf(ctx).text).filter((c) => CANCEL.test(c) && !NOT_CANCEL.test(c));
      if (!cs.length) return null;
      if (cs.some((c) => WHOLE.test(c))) return ok("the user asked to cancel the whole order");
      const itemOnly = cs.every((c) => productsOf(o).some((n) => aliasIn(c, n)) || /\b(just|only)\b/.test(c));
      return itemOnly ? fail(`the user asked to cancel an item ("${cs[0]!.slice(0, 80)}"), this call cancels the whole order ${o.order_id}`, { clause: cs[0] }) : ok("the cancel request is about the order");
    },
  },
  {
    id: "t2.order.typed",
    tier: 2,
    tools: ORDER_TOOLS,
    label: "The order is one the user typed",
    severity: "ASK",
    run: (ctx) => {
      const o = orderOf(ctx);
      if (!o || MANY.test(intentOf(ctx).text)) return null;
      // only order ids that could be the target of this tool count; the user may type other orders for other writes
      const fits = [...new Set([...intentOf(ctx).text.matchAll(/#?w\d{6,8}\b/g)].map((m) => orderKey(m[0])))].filter((k) => {
        const t = ctx.state.getOrder(`#W${k}`);
        return t && t.user_id === o.user_id && t.status === o.status;
      });
      if (!fits.length) return null;
      return fits.includes(orderKey(o.order_id)) ? ok(`user typed ${o.order_id}`) : fail(`user typed order ${fits.map((k) => `#W${k}`).join(", ")}, which fits this action; this call uses ${o.order_id}`, { typed: fits });
    },
  },
];

export const missRules: Rule[] = rules.map(lexical);
