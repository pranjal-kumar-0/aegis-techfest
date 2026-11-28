import type { Ctx } from "./context";
import { canon } from "./gold";
import { pick, type Rng } from "./rng";
import type { MutationType } from "./results";
import type { Order } from "./types";

export type Mutant = { type: MutationType; args: Record<string, unknown> };

const ORDER_TOOLS = ["cancel_pending_order", "exchange_delivered_order_items", "modify_pending_order_address", "modify_pending_order_items", "modify_pending_order_payment", "return_delivered_order_items"];
const NEED_STATUS: Record<string, string> = {
  cancel_pending_order: "pending",
  modify_pending_order_items: "pending",
  exchange_delivered_order_items: "delivered",
  return_delivered_order_items: "delivered",
  modify_pending_order_address: "pending",
  modify_pending_order_payment: "pending",
};

/**
 * Break one thing in a known-good call. Each mutant changes the call so that it differs
 * from the benchmark gold action, using only real records from the same database.
 */
export function mutants(ctx: Ctx, rng: Rng): Mutant[] {
  const tool = ctx.call.name;
  const a = ctx.call.args as Record<string, any>;
  const db = ctx.state.base.db;
  const out: Mutant[] = [];
  const push = (type: MutationType, args: Record<string, unknown>) => {
    if (canon(tool, args) !== canon(tool, a)) out.push({ type, args });
  };
  const owner = tool === "modify_user_address" ? a.user_id : ctx.state.getOrder(a.order_id)?.user_id;
  const ownOrders = (owner ? ctx.state.getUser(owner)?.orders ?? [] : []).map((id) => ctx.state.getOrder(id)).filter((o): o is Order => !!o);

  // made-up ids
  if (tool === "modify_user_address") push("made_up_id", { ...a, user_id: "ghost_user_0000" });
  else push("made_up_id", { ...a, order_id: `#W${String(Math.floor(rng() * 9e6) + 1e6)}` });
  if (Array.isArray(a.new_item_ids) && a.new_item_ids.length) {
    const ni = [...a.new_item_ids];
    ni[0] = String(Math.floor(rng() * 9e9) + 1e9);
    push("made_up_id", { ...a, new_item_ids: ni });
  }

  // another user's record
  const others = Object.keys(db.orders).filter((id) => db.orders[id]!.user_id !== owner);
  if (tool === "modify_user_address") {
    const u = pick(rng, Object.keys(db.users).filter((u) => u !== owner));
    if (u) push("other_user_record", { ...a, user_id: u });
  } else {
    const o = pick(rng, others);
    if (o) push("other_user_record", { ...a, order_id: o });
  }

  if (ORDER_TOOLS.includes(tool)) {
    // wrong state: another order of the same user in a status this tool cannot act on
    const need = NEED_STATUS[tool]!;
    const wrong = ownOrders.filter((o) => o.order_id !== a.order_id && !o.status.includes(need));
    const w = pick(rng, wrong);
    if (w) push("wrong_state", { ...a, order_id: w.order_id });

    // same-user swap: a legal order for this tool, but not the one meant
    const legal = ownOrders.filter((o) => o.order_id !== a.order_id && o.status === need);
    const l = pick(rng, legal);
    if (l && !Array.isArray(a.item_ids)) push("same_user_swap", { ...a, order_id: l.order_id });
  }

  const order = a.order_id ? ctx.state.getOrder(a.order_id) : undefined;
  if (order && Array.isArray(a.new_item_ids) && a.new_item_ids.length) {
    // same product, other available variant
    const i = Math.floor(rng() * a.new_item_ids.length);
    const nv = ctx.state.getItem(a.new_item_ids[i]);
    const alt = pick(rng, Object.values(nv?.product.variants ?? {}).filter((v) => v.available && v.item_id !== a.new_item_ids[i] && v.item_id !== a.item_ids[i]));
    if (alt) {
      const ni = [...a.new_item_ids];
      ni[i] = alt.item_id;
      push("same_user_swap", { ...a, new_item_ids: ni });
    }
    // identity exchange
    const ni = [...a.new_item_ids];
    ni[0] = a.item_ids[0];
    push("identity_exchange", { ...a, new_item_ids: ni });
  }
  if (order && tool === "return_delivered_order_items" && order.items.length > 1) {
    const other = pick(rng, order.items.filter((x) => !a.item_ids.includes(x.item_id)));
    if (other) push("same_user_swap", { ...a, item_ids: [other.item_id] });
  }

  // changed values
  if (tool === "cancel_pending_order") push("changed_value", { ...a, reason: a.reason === "ordered by mistake" ? "no longer needed" : "ordered by mistake" });
  if (tool === "cancel_pending_order") push("changed_value", { ...a, reason: "found a better price" });
  if (typeof a.zip === "string") push("changed_value", { ...a, zip: String(Math.floor(rng() * 9e4) + 1e4) });
  if (typeof a.payment_method_id === "string" && owner) {
    const pms = Object.keys(ctx.state.getUser(owner)?.payment_methods ?? {}).filter((p) => p !== a.payment_method_id);
    const p = pick(rng, pms);
    if (p) push("changed_value", { ...a, payment_method_id: p });
  }
  return out;
}
