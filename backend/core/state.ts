import type { DbIndex } from "./db";
import type { Order, PaymentMethod, Product, ToolCall, User, Variant } from "./types";

/**
 * Database as the agent would see it at a point in a conversation.
 * Base db.json plus an overlay of every object returned by earlier successful writes,
 * plus a gift card balance reducer (write results do not carry balances).
 */
export class StateView {
  private orders = new Map<string, Order>();
  private users = new Map<string, User>();

  constructor(readonly base: DbIndex) {}

  clone(): StateView {
    const c = new StateView(this.base);
    for (const [k, v] of this.orders) c.orders.set(k, structuredClone(v));
    for (const [k, v] of this.users) c.users.set(k, structuredClone(v));
    return c;
  }

  getOrder(id: string): Order | undefined {
    return this.orders.get(id) ?? this.base.db.orders[id];
  }

  getUser(id: string): User | undefined {
    return this.users.get(id) ?? this.base.db.users[id];
  }

  getProduct(id: string): Product | undefined {
    return this.base.db.products[id];
  }

  getItem(itemId: string): { product: Product; variant: Variant } | undefined {
    return this.base.items.get(itemId);
  }

  /** Writable user copy (copy on first write). */
  private userForWrite(id: string): User | undefined {
    let u = this.users.get(id);
    if (!u) {
      const b = this.base.db.users[id];
      if (!b) return undefined;
      u = structuredClone(b);
      this.users.set(id, u);
    }
    return u;
  }

  private adjustGift(userId: string, pmId: string, delta: number) {
    const u = this.userForWrite(userId);
    const pm = u?.payment_methods[pmId];
    if (pm && pm.source === "gift_card") pm.balance = Math.round((pm.balance + delta) * 100) / 100;
  }

  paymentMethod(userId: string, pmId: string): PaymentMethod | undefined {
    return this.getUser(userId)?.payment_methods[pmId];
  }

  /** Apply a write that the real tool accepted. `result` is the tool message content. */
  applyWrite(call: ToolCall, result: string) {
    const a = call.args as Record<string, any>;
    let parsed: any;
    try {
      parsed = JSON.parse(result);
    } catch {
      return;
    }
    const before = typeof a.order_id === "string" ? this.getOrder(a.order_id) : undefined;
    const beforeSnapshot = before ? structuredClone(before) : undefined;

    if (call.name === "modify_user_address") {
      if (parsed?.user_id) this.users.set(parsed.user_id, parsed as User);
      return;
    }
    if (!parsed?.order_id || !beforeSnapshot) return;
    const order = parsed as Order;

    if (call.name === "cancel_pending_order") {
      for (const p of beforeSnapshot.payment_history) {
        this.adjustGift(order.user_id, p.payment_method_id, p.amount);
      }
    } else if (call.name === "modify_pending_order_items") {
      let diff = 0;
      const olds: string[] = a.item_ids ?? [];
      const news: string[] = a.new_item_ids ?? [];
      olds.forEach((oid, i) => {
        const oldItem = beforeSnapshot.items.find((x) => x.item_id === oid);
        const nv = this.getItem(news[i] ?? "");
        if (oldItem && nv) diff += nv.variant.price - oldItem.price;
      });
      this.adjustGift(order.user_id, a.payment_method_id, -diff);
    } else if (call.name === "modify_pending_order_payment") {
      const amount = beforeSnapshot.payment_history[0]?.amount ?? 0;
      this.adjustGift(order.user_id, a.payment_method_id, -amount);
      const oldPm = beforeSnapshot.payment_history[0]?.payment_method_id;
      if (oldPm) this.adjustGift(order.user_id, oldPm, amount);
    }
    this.orders.set(order.order_id, order);
  }
}
