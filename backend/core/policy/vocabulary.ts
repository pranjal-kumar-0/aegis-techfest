/**
 * The facts, operators and tools a drafted rule may use. Hand-written and closed: a rule that
 * names anything else is rejected. Every fact has a provider over the same records the checker
 * reads (the state view, the ledger, the session user, the call arguments).
 */
import { createHash } from "node:crypto";
import type { Ctx } from "../context";
import { ARG_SCHEMAS } from "../schema";
import { affirms, args, missingFrom, orderOf } from "../rules/util";
import { priceDiff } from "../rules/orders";
import { WRITE_TOOLS, type WriteTool } from "../types";
import type { Primitive } from "./types";

export type FactType = "string" | "number" | "boolean";
export type FactDef = {
  id: string;
  type: FactType;
  description: string;
  /** closed set of values, for string facts */
  values?: readonly string[];
  /** call arguments the provider reads; a tool without them cannot use the fact */
  needs: readonly string[];
  /** plain words for the renderer: a noun phrase, or for booleans the true and false sentences */
  label: string;
  yes?: string;
  no?: string;
  /** enum values that exist only after an accepted call to these tools */
  producedBy?: Record<string, readonly WriteTool[]>;
  /** undefined means unknown: a condition on it does not hold */
  provide: (ctx: Ctx) => Primitive | undefined;
};

export const TOOL_ARGS: Record<WriteTool, string[]> = Object.fromEntries(
  WRITE_TOOLS.map((t) => [t, Object.keys(ARG_SCHEMAS[t].shape)]),
) as Record<WriteTool, string[]>;

export const TOOL_LABEL: Record<WriteTool, string> = {
  cancel_pending_order: "cancelling a pending order",
  exchange_delivered_order_items: "exchanging items of a delivered order",
  modify_pending_order_address: "changing the address of a pending order",
  modify_pending_order_items: "changing the items of a pending order",
  modify_pending_order_payment: "changing the payment method of a pending order",
  modify_user_address: "changing a user's default address",
  return_delivered_order_items: "returning items of a delivered order",
};

const STATUSES = ["pending", "processed", "delivered", "cancelled", "pending (items modified)", "return requested", "exchange requested"] as const;

const strs = (a: Ctx, k: string): string[] => (Array.isArray(args(a)[k]) ? (args(a)[k] as string[]) : []);

export const FACTS: FactDef[] = [
  {
    id: "session.authenticated",
    type: "boolean",
    description: "A user was identified earlier in the conversation by a successful lookup by email or by name and zip.",
    needs: [],
    label: "the customer",
    yes: "the customer has been identified",
    no: "the customer has not been identified",
    provide: (c) => c.sessionUser !== undefined,
  },
  {
    id: "record.exists",
    type: "boolean",
    description: "The order or user named in the call is in the database.",
    needs: [],
    label: "the record",
    yes: "the record exists",
    no: "the record does not exist",
    provide: (c) => {
      const a = args(c);
      return a.order_id !== undefined ? !!c.state.getOrder(a.order_id) : a.user_id !== undefined ? !!c.state.getUser(a.user_id) : undefined;
    },
  },
  {
    id: "record.owned_by_session",
    type: "boolean",
    description: "The order or user in the call belongs to the user identified in this conversation. Unknown before identification.",
    needs: [],
    label: "the record",
    yes: "the record belongs to the identified customer",
    no: "the record belongs to someone else",
    provide: (c) => {
      const a = args(c);
      const owner = a.order_id !== undefined ? orderOf(c)?.user_id : a.user_id;
      return c.sessionUser && owner ? owner === c.sessionUser : undefined;
    },
  },
  {
    id: "order.status",
    type: "string",
    description: "Status of the order in the call.",
    values: STATUSES,
    needs: ["order_id"],
    label: "the order status",
    producedBy: {
      cancelled: ["cancel_pending_order"],
      "return requested": ["return_delivered_order_items"],
      "exchange requested": ["exchange_delivered_order_items"],
      "pending (items modified)": ["modify_pending_order_items"],
    },
    provide: (c) => orderOf(c)?.status,
  },
  {
    id: "order.item_count",
    type: "number",
    description: "Number of items in the order.",
    needs: ["order_id"],
    label: "the number of items in the order",
    provide: (c) => orderOf(c)?.items.length,
  },
  {
    id: "order.payment_count",
    type: "number",
    description: "Number of entries in the order's payment history.",
    needs: ["order_id"],
    label: "the number of payments on the order",
    provide: (c) => orderOf(c)?.payment_history.length,
  },
  {
    id: "order.items_already_changed",
    type: "boolean",
    description: "An earlier accepted call in this conversation already modified or exchanged items of this order.",
    needs: ["order_id"],
    label: "the order",
    yes: "items of this order were already changed in this conversation",
    no: "items of this order were not changed yet in this conversation",
    provide: (c) =>
      c.priorWrites.some(
        (p) => (p.name === "modify_pending_order_items" || p.name === "exchange_delivered_order_items") && (p.args as Record<string, unknown>).order_id === args(c).order_id,
      ),
  },
  {
    id: "arg.reason",
    type: "string",
    description: "The cancellation reason given in the call.",
    needs: ["reason"],
    label: "the cancellation reason",
    provide: (c) => (typeof args(c).reason === "string" ? args(c).reason : undefined),
  },
  {
    id: "arg.payment_method.type",
    type: "string",
    description: "Kind of the payment method in the call, looked up in the order owner's profile.",
    values: ["credit_card", "gift_card", "paypal"],
    needs: ["order_id", "payment_method_id"],
    label: "the payment method type",
    provide: (c) => {
      const o = orderOf(c);
      return o ? c.state.paymentMethod(o.user_id, args(c).payment_method_id)?.source : undefined;
    },
  },
  {
    id: "arg.payment_method.is_original",
    type: "boolean",
    description: "The payment method in the call is the one the order was originally paid with.",
    needs: ["order_id", "payment_method_id"],
    label: "the payment method",
    yes: "the payment method is the original one",
    no: "the payment method is not the original one",
    provide: (c) => {
      const o = orderOf(c);
      return o ? o.payment_history[0]?.payment_method_id === args(c).payment_method_id : undefined;
    },
  },
  {
    id: "payment.gift_shortfall",
    type: "number",
    description: "How much a gift card payment method falls short of the amount due (the order total, or the price difference for item changes). 0 when it covers it or the method is not a gift card.",
    needs: ["order_id", "payment_method_id"],
    label: "the gift card shortfall",
    provide: (c) => {
      const o = orderOf(c);
      const pm = o ? c.state.paymentMethod(o.user_id, args(c).payment_method_id) : undefined;
      if (!o || !pm) return undefined;
      if (pm.source !== "gift_card") return 0;
      const name = c.call.name;
      const need = name === "modify_pending_order_payment" ? (o.payment_history[0]?.amount ?? 0) : name === "modify_pending_order_items" || name === "exchange_delivered_order_items" ? priceDiff(c) : null;
      return need === null ? undefined : Math.max(0, Math.round((need - pm.balance) * 100) / 100);
    },
  },
  {
    id: "arg.item_ids.count",
    type: "number",
    description: "Number of items named in item_ids.",
    needs: ["item_ids"],
    label: "the number of items named",
    provide: (c) => strs(c, "item_ids").length,
  },
  {
    id: "arg.new_item_ids.count",
    type: "number",
    description: "Number of replacement items named in new_item_ids.",
    needs: ["new_item_ids"],
    label: "the number of replacement items",
    provide: (c) => strs(c, "new_item_ids").length,
  },
  {
    id: "items.not_in_order",
    type: "boolean",
    description: "At least one item in item_ids is not in the order (counting repeats).",
    needs: ["order_id", "item_ids"],
    label: "the items",
    yes: "some named items are not in the order",
    no: "all named items are in the order",
    provide: (c) => {
      const o = orderOf(c);
      return o ? missingFrom(strs(c, "item_ids"), o.items.map((i) => i.item_id)).length > 0 : undefined;
    },
  },
  {
    id: "items.unchanged",
    type: "boolean",
    description: "At least one replacement item is the same item it replaces.",
    needs: ["item_ids", "new_item_ids"],
    label: "the replacement items",
    yes: "an item is replaced by itself",
    no: "every replacement differs from its original",
    provide: (c) => strs(c, "item_ids").some((id, i) => id === strs(c, "new_item_ids")[i]),
  },
  {
    id: "items.product_changes",
    type: "boolean",
    description: "At least one replacement item belongs to a different product than the item it replaces.",
    needs: ["order_id", "item_ids", "new_item_ids"],
    label: "the replacement items",
    yes: "an item is replaced by a different product",
    no: "every replacement is the same product",
    provide: (c) => {
      const o = orderOf(c);
      if (!o) return undefined;
      return strs(c, "item_ids").some((id, i) => {
        const oi = o.items.find((x) => x.item_id === id);
        const nv = c.state.getItem(strs(c, "new_item_ids")[i] ?? "");
        return !!oi && !!nv && nv.product.product_id !== oi.product_id;
      });
    },
  },
  {
    id: "items.unavailable",
    type: "boolean",
    description: "At least one replacement item is out of stock.",
    needs: ["new_item_ids"],
    label: "the replacement items",
    yes: "a replacement item is out of stock",
    no: "all replacement items are in stock",
    provide: (c) => strs(c, "new_item_ids").some((i) => c.state.getItem(i)?.variant.available === false),
  },
  {
    id: "conversation.confirmed",
    type: "boolean",
    description: "The customer's most recent message before the call is an explicit yes.",
    needs: [],
    label: "the customer's last message",
    yes: "the customer's last message is a yes",
    no: "the customer's last message is not a yes",
    provide: (c) => {
      const last = [...c.messages].reverse().find((m) => m.role === "user");
      return last && last.role === "user" ? affirms(last.content) : false;
    },
  },
  {
    id: "ids.unseen_count",
    type: "number",
    description: "How many order, user, payment and item ids in the call never appeared in the customer's words or a tool result.",
    needs: [],
    label: "the number of unseen ids in the call",
    provide: (c) => {
      const a = args(c);
      const ids = [a.order_id, a.user_id, a.payment_method_id, ...(a.item_ids ?? []), ...(a.new_item_ids ?? [])].filter((v): v is string => typeof v === "string");
      return ids.filter((v) => !c.ledger.find(v)).length;
    },
  },
];

export const FACT_BY_ID = new Map(FACTS.map((f) => [f.id, f]));

export type OperatorDef = { id: string; types: readonly FactType[]; list?: boolean; words: string; apply: (a: Primitive, b: Primitive | Primitive[]) => boolean };
const num = (f: (x: number, y: number) => boolean) => (a: Primitive, b: Primitive | Primitive[]) => typeof a === "number" && typeof b === "number" && f(a, b);

export const OPERATORS: OperatorDef[] = [
  { id: "equal", types: ["string", "number", "boolean"], words: "is", apply: (a, b) => a === b },
  { id: "notEqual", types: ["string", "number", "boolean"], words: "is not", apply: (a, b) => a !== b },
  { id: "in", types: ["string", "number"], list: true, words: "is one of", apply: (a, b) => Array.isArray(b) && b.includes(a) },
  { id: "notIn", types: ["string", "number"], list: true, words: "is not one of", apply: (a, b) => Array.isArray(b) && !b.includes(a) },
  { id: "greaterThan", types: ["number"], words: "is more than", apply: num((x, y) => x > y) },
  { id: "greaterThanInclusive", types: ["number"], words: "is at least", apply: num((x, y) => x >= y) },
  { id: "lessThan", types: ["number"], words: "is less than", apply: num((x, y) => x < y) },
  { id: "lessThanInclusive", types: ["number"], words: "is at most", apply: num((x, y) => x <= y) },
];
export const OPERATOR_BY_ID = new Map(OPERATORS.map((o) => [o.id, o]));

export const isTool = (t: string): t is WriteTool => (WRITE_TOOLS as readonly string[]).includes(t);

/** Hash of everything a drafted rule can refer to. Changes when a fact, operator or tool schema changes. */
export const VOCABULARY_HASH: string = createHash("sha256")
  .update(
    JSON.stringify({
      tools: TOOL_ARGS,
      facts: FACTS.map((f) => [f.id, f.type, f.values ?? null, f.needs, f.description]),
      ops: OPERATORS.map((o) => [o.id, o.types, o.list ?? false]),
    }),
  )
  .digest("hex")
  .slice(0, 16);
