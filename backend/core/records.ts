import { OrderSchema, ProductSchema, UserSchema } from "./recordSchemas";
import type { Db, Message } from "./types";

const empty = (): Db => ({ users: {}, orders: {}, products: {} });

function take(db: Db, v: unknown): void {
  if (Array.isArray(v)) {
    for (const x of v) take(db, x);
    return;
  }
  if (!v || typeof v !== "object") return;
  const o = OrderSchema.safeParse(v);
  if (o.success) {
    db.orders[o.data.order_id] = o.data;
    return;
  }
  const u = UserSchema.safeParse(v);
  if (u.success) {
    db.users[u.data.user_id] = u.data;
    return;
  }
  const p = ProductSchema.safeParse(v);
  if (p.success) db.products[p.data.product_id] = p.data;
}

/**
 * Collect order, user and product records from JSON tool results.
 * Later results overwrite earlier ones. Objects that do not pass the full schema are ignored.
 */
export function harvestRecords(messages: Message[]): Db {
  const db = empty();
  for (const m of messages) {
    if (m.role !== "tool" || m.error) continue;
    try {
      take(db, JSON.parse(m.content));
    } catch {
      /* not JSON */
    }
  }
  return db;
}

/** Union of record sets. Later parts win. */
export function mergeDb(...parts: Partial<Db>[]): Db {
  const out = empty();
  for (const p of parts) {
    Object.assign(out.users, p.users);
    Object.assign(out.orders, p.orders);
    Object.assign(out.products, p.products);
  }
  return out;
}
