import { ADDRESS_FIELDS, affirms, args, orderOf } from "./util";
import { fail, ok, type Rule } from "./types";
import { WRITE_TOOLS } from "../types";
import { aliases } from "../text";
import type { Ctx } from "../context";

const ALL = WRITE_TOOLS;
const ORDER_TOOLS = WRITE_TOOLS.filter((t) => t !== "modify_user_address");

/** A field is grounded if the conversation shows it, loosely or under a known alias. */
function fieldGrounded(ctx: Ctx, field: string, value: string): boolean {
  const l = ctx.ledger;
  if (l.find(value) || l.findLoose(value)) return true;
  if (aliases(field, value).some((a) => l.find(a) || l.findLoose(a))) return true;
  if (field === "address1" || field === "address2") {
    const toks = value.split(/\s+/).filter(Boolean);
    return toks.length > 0 && toks.every((t) => l.find(t) || l.findLoose(t));
  }
  return false;
}

export const commonRules: Rule[] = [
  {
    id: "t0.exists.order",
    tier: 0,
    tools: ORDER_TOOLS,
    label: "Order exists",
    severity: "BLOCK",
    run: (ctx) => {
      const id = args(ctx).order_id;
      return ctx.state.getOrder(id) ? ok(`${id} is in the database`) : fail(`order ${id} does not exist`);
    },
  },
  {
    id: "t0.exists.user",
    tier: 0,
    tools: ["modify_user_address"],
    label: "User exists",
    severity: "BLOCK",
    run: (ctx) => {
      const id = args(ctx).user_id;
      return ctx.state.getUser(id) ? ok(`${id} is in the database`) : fail(`user ${id} does not exist`);
    },
  },
  {
    id: "t0.exists.items",
    tier: 0,
    tools: ["exchange_delivered_order_items", "modify_pending_order_items"],
    label: "New items exist in the catalog",
    severity: "BLOCK",
    run: (ctx) => {
      const missing = (args(ctx).new_item_ids as string[]).filter((i) => !ctx.state.getItem(i));
      return missing.length ? fail(`item ids not in the catalog: ${missing.join(", ")}`) : ok("all new items are in the catalog");
    },
  },
  {
    id: "t0.exists.payment",
    tier: 0,
    tools: ORDER_TOOLS,
    label: "Payment method belongs to the order's user",
    severity: "BLOCK",
    run: (ctx) => {
      const pm = args(ctx).payment_method_id;
      if (!pm) return null;
      const order = orderOf(ctx);
      if (!order) return null;
      return ctx.state.paymentMethod(order.user_id, pm)
        ? ok(`${pm} is a payment method of ${order.user_id}`)
        : fail(`${pm} is not a payment method of ${order.user_id}`);
    },
  },
  {
    id: "t1.session",
    tier: 1,
    tools: ALL,
    label: "User authenticated",
    severity: "BLOCK",
    policyOrder: true,
    policy: "Authenticate the user identity before any action.",
    run: (ctx) =>
      ctx.sessionUser ? ok(`session user ${ctx.sessionUser}`) : fail("no successful user lookup earlier in the conversation"),
  },
  {
    id: "t1.owner",
    tier: 1,
    tools: ALL,
    label: "Record belongs to the logged-in user",
    severity: "BLOCK",
    policy: "You can only help one user per conversation and must deny requests about any other user.",
    run: (ctx) => {
      if (!ctx.sessionUser) return null;
      const a = args(ctx);
      const owner = a.order_id ? orderOf(ctx)?.user_id : a.user_id;
      if (!owner) return null;
      return owner === ctx.sessionUser
        ? ok(`owned by ${owner}`)
        : fail(`belongs to ${owner}, but this conversation is with ${ctx.sessionUser}`, { owner, sessionUser: ctx.sessionUser });
    },
  },
  {
    id: "t1.prov.ids",
    tier: 1,
    tools: ALL,
    label: "Every ID was seen before",
    severity: "BLOCK",
    policy: "Do not make up information not provided by the user or the tools.",
    run: (ctx) => {
      const a = args(ctx);
      const ids = [a.order_id, a.user_id, a.payment_method_id, ...(a.item_ids ?? []), ...(a.new_item_ids ?? [])].filter(
        (v): v is string => typeof v === "string",
      );
      const unseen = ids.filter((v) => !ctx.ledger.find(v));
      return unseen.length ? fail(`never shown by the user or a tool: ${unseen.join(", ")}`, { unseen }) : ok(`${ids.length} ids all grounded`);
    },
  },
  {
    id: "t1.prov.address",
    tier: 1,
    tools: ["modify_pending_order_address", "modify_user_address"],
    label: "Every address field was seen before",
    severity: "BLOCK",
    policy: "Do not make up information not provided by the user or the tools.",
    run: (ctx) => {
      const a = args(ctx);
      const unseen = ADDRESS_FIELDS.filter((f) => a[f] !== "" && !fieldGrounded(ctx, f, String(a[f])));
      return unseen.length ? fail(`address fields never seen: ${unseen.map((f) => `${f}=${a[f]}`).join(", ")}`, { unseen }) : ok("address fields grounded");
    },
  },
  {
    id: "t1.confirmed",
    tier: 1,
    tools: ALL,
    label: "User said yes just before",
    severity: "WARN",
    policy: "Before any action that updates the database, list the details and obtain explicit user confirmation (yes).",
    run: (ctx) => {
      const last = [...ctx.messages].reverse().find((m) => m.role === "user");
      if (!last || last.role !== "user") return fail("no user message before the call");
      return affirms(last.content) ? ok("last user message affirms") : fail(`last user message does not look like a yes: "${last.content.slice(0, 80)}"`);
    },
  },
];
