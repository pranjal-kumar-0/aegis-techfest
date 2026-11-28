/**
 * Human labels for the ids inside a tool call, so a reader sees "Order of Sofia Rossi" next to
 * #W5918442. Built either from records the agent saw (demo, audit) or from the `resolved`
 * list of a CheckResult (Try it). A missing id gets warn "no record".
 */
import type { Message } from "./api";
import type { CheckResult } from "./v1";
import { findOrderItem, findPayment, findVariant, type RecordBook } from "./records";

export type IdLabel = { id: string; kind: "order" | "user" | "item" | "payment"; text: string; detail?: string; warn?: string };

const optionText = (o: Record<string, unknown>): string => Object.values(o).map(String).join(", ");
const isObj = (x: unknown): x is Record<string, unknown> => typeof x === "object" && x !== null && !Array.isArray(x);

/** "yusuf_rossi_9620" to "Yusuf Rossi". */
export function nameFromUserId(id: string): string {
  const parts = id.split("_").filter((p) => p && !/^\d+$/.test(p));
  return parts.map((p) => p.charAt(0).toUpperCase() + p.slice(1)).join(" ") || id;
}

function paymentText(p: { source?: unknown; brand?: unknown; last_four?: unknown; balance?: unknown }): string {
  if (p.source === "credit_card") return `${String(p.brand ?? "Card")} ending ${String(p.last_four ?? "")}`.replace(/^./, (c) => c.toUpperCase());
  if (p.source === "gift_card") return `Gift card, $${typeof p.balance === "number" ? p.balance.toFixed(2) : "?"}`;
  return "PayPal";
}

export function idLabelsFromBook(book: RecordBook, sessionUser?: string): Map<string, IdLabel> {
  const out = new Map<string, IdLabel>();
  for (const [id, { value: o }] of book.orders) {
    const lab: IdLabel = { id, kind: "order", text: `Order of ${nameFromUserId(o.user_id)}`, detail: `${o.status}, ${o.address.city}, ${o.address.state}` };
    if (sessionUser && o.user_id !== sessionUser) lab.warn = "not this customer";
    out.set(id, lab);
  }
  for (const [id, { value: u }] of book.users) out.set(id, { id, kind: "user", text: `${u.name.first_name} ${u.name.last_name}` });
  for (const { value: o } of book.orders.values()) {
    for (const it of o.items) if (!out.has(it.item_id)) out.set(it.item_id, { id: it.item_id, kind: "item", text: it.name, detail: optionText(it.options) });
  }
  for (const { value: p } of book.products.values()) {
    for (const v of Object.values(p.variants)) if (!out.has(v.item_id)) out.set(v.item_id, { id: v.item_id, kind: "item", text: p.name, detail: optionText(v.options) });
  }
  for (const { value: u } of book.users.values()) {
    for (const [id, pm] of Object.entries(u.payment_methods)) out.set(id, { id, kind: "payment", text: paymentText(pm) });
  }
  return out;
}

/** Same lookups by id, for ids that were not in the book (variants, payments of other users). */
export function lookupLabel(book: RecordBook, id: string, orderId?: string): IdLabel | undefined {
  const it = findOrderItem(book, id, orderId);
  if (it) return { id, kind: "item", text: it.item.name, detail: optionText(it.item.options) };
  const v = findVariant(book, id);
  if (v) return { id, kind: "item", text: v.product.name, detail: optionText(v.variant.options) };
  const p = findPayment(book, id);
  if (p) return { id, kind: "payment", text: paymentText(p.method) };
  return undefined;
}

export function idLabelsFromResolved(resolved: CheckResult["resolved"], sessionUser: string | null): Map<string, IdLabel> {
  const out = new Map<string, IdLabel>();
  for (const r of resolved) {
    const d = r.data;
    const missing = d.missing === true;
    if (r.kind === "order") {
      if (missing) {
        out.set(r.id, { id: r.id, kind: "order", text: "Unknown order", warn: "no record" });
        continue;
      }
      const owner = typeof d.user_id === "string" ? d.user_id : undefined;
      const addr = isObj(d.address) ? d.address : {};
      const where = [addr.city, addr.state].filter((x): x is string => typeof x === "string").join(", ");
      const lab: IdLabel = { id: r.id, kind: "order", text: owner ? `Order of ${nameFromUserId(owner)}` : "Order", detail: [d.status, where].filter(Boolean).join(", ") };
      if (owner && sessionUser && owner !== sessionUser) lab.warn = "not this customer";
      out.set(r.id, lab);
    } else if (r.kind === "order_item") {
      if (d.in_order === false) out.set(r.id, { id: r.id, kind: "item", text: "Item", warn: "not in this order" });
      else out.set(r.id, { id: r.id, kind: "item", text: typeof d.name === "string" ? d.name : "Item", detail: isObj(d.options) ? optionText(d.options) : undefined });
    } else if (r.kind === "new_item") {
      if (missing) out.set(r.id, { id: r.id, kind: "item", text: "Unknown item", warn: "no record" });
      else out.set(r.id, { id: r.id, kind: "item", text: typeof d.product === "string" ? d.product : "Item", detail: isObj(d.options) ? optionText(d.options) : undefined, warn: d.available === false ? "not available" : undefined });
    } else if (r.kind === "payment_method") {
      if (d.on_file === false) out.set(r.id, { id: r.id, kind: "payment", text: "Payment method", warn: "no record" });
      else out.set(r.id, { id: r.id, kind: "payment", text: paymentText(d) });
    }
  }
  return out;
}

const USER_ID = /^[a-z]+_[a-z]+_\d+$/;

/** The customer of a transcript: first successful find_user_id_* result. */
export function sessionUserOf(messages: Message[]): string | undefined {
  const names = new Map<string, string>();
  for (const m of messages) {
    if (m.role === "assistant") for (const c of m.calls) names.set(c.id, c.name);
    else if (m.role === "tool" && !m.error && names.get(m.callId)?.startsWith("find_user_id")) {
      const id = m.content.trim().replace(/^"|"$/g, "");
      if (USER_ID.test(id)) return id;
    }
  }
  return undefined;
}
