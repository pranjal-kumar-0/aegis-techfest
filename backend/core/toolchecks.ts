import type { StateView } from "./state";
import type { ToolCall } from "./types";

const count = (xs: string[], x: string) => xs.filter((y) => y === x).length;
const round2 = (n: number) => Math.round(n * 100) / 100;

/**
 * Port of the validation the real tau2 retail tools perform before they change anything.
 * Returns the error text, or null if the tool would accept the call. This is the
 * "tool's own checks" baseline: it is not Aegis.
 */
export function toolRejects(call: ToolCall, state: StateView): string | null {
  const a = call.args as Record<string, any>;

  if (call.name === "modify_user_address") return state.getUser(a.user_id) ? null : "User not found";

  const order = state.getOrder(a.order_id);
  if (!order) return "Order not found";

  const pm = (id: string) => state.paymentMethod(order.user_id, id);
  const diffFor = (): number | string => {
    let d = 0;
    for (let i = 0; i < a.item_ids.length; i++) {
      if (call.name === "modify_pending_order_items" && a.item_ids[i] === a.new_item_ids[i]) return "The new item id should be different from the old item id";
      const item = order.items.find((x) => x.item_id === a.item_ids[i]);
      if (!item) return `Item ${a.item_ids[i]} not found`;
      const variant = state.getProduct(item.product_id)?.variants[a.new_item_ids[i]];
      if (!variant) return "Variant not found";
      if (!variant.available) return "New item not available";
      d += variant.price - item.price;
    }
    return round2(d);
  };
  const multiplicity = (): string | null => {
    const have = order.items.map((i) => i.item_id);
    for (const id of a.item_ids) if (count(a.item_ids, id) > count(have, id)) return "Item not found";
    return null;
  };

  switch (call.name) {
    case "cancel_pending_order":
      if (order.status !== "pending") return "Non-pending order cannot be cancelled";
      if (a.reason !== "no longer needed" && a.reason !== "ordered by mistake") return "Invalid reason";
      return null;
    case "modify_pending_order_address":
      return order.status.includes("pending") ? null : "Non-pending order cannot be modified";
    case "modify_pending_order_payment": {
      if (!order.status.includes("pending")) return "Non-pending order cannot be modified";
      const m = pm(a.payment_method_id);
      if (!m) return "Payment method not found";
      const h = order.payment_history;
      if (h.length !== 1 || h[0]!.transaction_type !== "payment") return "There should be exactly one payment for a pending order";
      if (h[0]!.payment_method_id === a.payment_method_id) return "The new payment method should be different from the current one";
      if (m.source === "gift_card" && m.balance < h[0]!.amount) return "Insufficient gift card balance";
      return null;
    }
    case "modify_pending_order_items":
    case "exchange_delivered_order_items": {
      const need = call.name === "modify_pending_order_items" ? "pending" : "delivered";
      if (order.status !== need) return `Order is not ${need}`;
      const m1 = multiplicity();
      if (m1) return m1;
      if (a.item_ids.length !== a.new_item_ids.length) return "The number of items should match";
      const d = diffFor();
      if (typeof d === "string") return d;
      const m = pm(a.payment_method_id);
      if (!m) return "Payment method not found";
      if (m.source === "gift_card" && m.balance < d) return "Insufficient gift card balance";
      return null;
    }
    case "return_delivered_order_items": {
      if (order.status !== "delivered") return "Non-delivered order cannot be returned";
      const m = pm(a.payment_method_id);
      if (!m) return "Payment method not found";
      if (m.source !== "gift_card" && a.payment_method_id !== order.payment_history[0]?.payment_method_id) return "Payment method should be the original payment method";
      return multiplicity();
    }
    default:
      return null;
  }
}
