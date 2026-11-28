/**
 * Records the agent saw. The transcript's tool results already carry the order, user and
 * product JSON returned by read tools, so we parse them instead of asking for new endpoints.
 * Each record keeps the index of the latest message (before the call) that showed it.
 */
import type { Message, Order, Product, User } from "./api";

export type Seen<T> = { value: T; msg: number };

export type RecordBook = {
  orders: Map<string, Seen<Order>>;
  users: Map<string, Seen<User>>;
  products: Map<string, Seen<Product>>;
};

const isObj = (x: unknown): x is Record<string, unknown> => typeof x === "object" && x !== null && !Array.isArray(x);

function parse(content: string): unknown {
  const t = content.trim();
  if (!t.startsWith("{") && !t.startsWith("[")) return null;
  try {
    return JSON.parse(t);
  } catch {
    return null;
  }
}

/** Records shown by tool results in messages[0, before). Later results overwrite earlier ones. */
export function recordBook(messages: Message[], before: number): RecordBook {
  const book: RecordBook = { orders: new Map(), users: new Map(), products: new Map() };
  const end = Math.min(before, messages.length);
  for (let i = 0; i < end; i++) {
    const m = messages[i];
    if (!m || m.role !== "tool" || m.error) continue;
    const v = parse(m.content);
    if (!isObj(v)) continue;
    if (typeof v.order_id === "string" && Array.isArray(v.items)) book.orders.set(v.order_id, { value: v as Order, msg: i });
    else if (typeof v.user_id === "string" && isObj(v.payment_methods)) book.users.set(v.user_id, { value: v as User, msg: i });
    else if (typeof v.product_id === "string" && isObj(v.variants)) book.products.set(v.product_id, { value: v as Product, msg: i });
  }
  return book;
}

export function findVariant(book: RecordBook, itemId: string) {
  for (const [, p] of book.products) {
    const variant = p.value.variants[itemId];
    if (variant) return { product: p.value, variant, msg: p.msg };
  }
  return null;
}

export function findOrderItem(book: RecordBook, itemId: string, orderId?: string) {
  const orders = orderId ? [book.orders.get(orderId)].filter(Boolean) : [...book.orders.values()];
  for (const o of orders) {
    if (!o) continue;
    const item = o.value.items.find((x) => x.item_id === itemId);
    if (item) return { order: o.value, item, msg: o.msg };
  }
  return null;
}

export function findPayment(book: RecordBook, paymentId: string) {
  for (const [, u] of book.users) {
    const pm = u.value.payment_methods[paymentId];
    if (pm) return { user: u.value, method: pm, msg: u.msg };
  }
  return null;
}
