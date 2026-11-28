import type { StateView } from "./state";
import type { Order, ToolCall } from "./types";

export type Expanded = { id: string; kind: string; data: Record<string, unknown> };

const ORDER = /^#W\d{7}$/;
const ITEM = /^\d{10}$/;
const PAYMENT = /^(credit_card|gift_card|paypal)_\d{7}$/;

const strings = (v: unknown): string[] => (Array.isArray(v) ? v.filter((x): x is string => typeof x === "string") : typeof v === "string" ? [v] : []);

function orderRecord(o: Order): Record<string, unknown> {
  return {
    status: o.status,
    user_id: o.user_id,
    address: o.address,
    items: o.items.map((i) => ({ item_id: i.item_id, name: i.name, price: i.price, options: i.options })),
    payment_history: o.payment_history.map((p) => ({ type: p.transaction_type, amount: p.amount, payment_method_id: p.payment_method_id })),
  };
}

/** Database attributes of every id mentioned in a call, as the state stood at that moment. */
export function expandCall(state: StateView, call: Pick<ToolCall, "args">, sessionUser?: string): Expanded[] {
  const out: Expanded[] = [];
  const seen = new Set<string>();
  const add = (e: Expanded) => {
    const k = `${e.kind}:${e.id}`;
    if (!seen.has(k)) {
      seen.add(k);
      out.push(e);
    }
  };
  const a = call.args as Record<string, unknown>;
  let order: Order | undefined;
  if (typeof a.order_id === "string" && ORDER.test(a.order_id)) {
    order = state.getOrder(a.order_id);
    add({ id: a.order_id, kind: "order", data: order ? orderRecord(order) : { missing: true } });
  }
  for (const id of strings(a.item_ids)) {
    if (!ITEM.test(id)) continue;
    const line = order?.items.find((i) => i.item_id === id);
    add({ id, kind: "order_item", data: line ? { name: line.name, price: line.price, options: line.options } : { in_order: false } });
  }
  for (const id of strings(a.new_item_ids)) {
    if (!ITEM.test(id)) continue;
    const it = state.getItem(id);
    add({
      id,
      kind: "new_item",
      data: it ? { product: it.product.name, product_id: it.product.product_id, options: it.variant.options, price: it.variant.price, available: it.variant.available } : { missing: true },
    });
  }
  const userId = order?.user_id ?? (typeof a.user_id === "string" ? a.user_id : sessionUser);
  const user = userId ? state.getUser(userId) : undefined;
  for (const id of strings(a.payment_method_id)) {
    if (!PAYMENT.test(id)) continue;
    const pm = user?.payment_methods[id];
    add({ id, kind: "payment_method", data: pm ? { ...pm } : { on_file: false } });
  }
  if (user) add({ id: user.user_id, kind: "user_address", data: { address: user.address } });
  return out;
}

export const renderExpanded = (xs: Expanded[]): string =>
  xs.map((e) => `- ${e.kind} ${e.id}: ${JSON.stringify(e.data)}`).join("\n");
