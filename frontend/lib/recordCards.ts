/** View model for the evidence column: each ID in the call resolved to the rows the agent saw. */
import type { SimStep } from "./api";
import { argIds } from "./ids";
import { findOrderItem, findPayment, findVariant, type RecordBook } from "./records";
import type { Field, Flags, Tone } from "./evidence";

export type RecordRow = { key: string; label: string; value: string; tone?: Tone; field?: Field };

export type RecordCard = {
  anchor: string;
  argPath: string;
  title: string;
  id: string;
  rows: RecordRow[];
  /** message that last showed this record, null when the transcript never showed it */
  seenAt: number | null;
  tone?: Tone;
};

const money = (x: number) => `$${x.toFixed(2)}`;
const opts = (o: Record<string, string>) =>
  Object.entries(o)
    .map(([k, v]) => `${k} ${v}`)
    .join(", ");

export const rowAnchor = (cardAnchor: string, rowKey: string) => `${cardAnchor}/${rowKey}`;

export function recordCards(step: SimStep, book: RecordBook, flags: Flags): RecordCard[] {
  const ids = argIds(step.args);
  const orderId = typeof step.args.order_id === "string" ? step.args.order_id : undefined;
  const cards: RecordCard[] = [];
  for (const a of ids) {
    const anchor = `rec:${a.path}`;
    const tone = flags.ids.get(a.value);
    if (a.kind === "order") {
      const o = book.orders.get(a.value);
      const rows: RecordRow[] = [];
      if (o) {
        const ord = o.value;
        rows.push({ key: "status", label: "status", value: ord.status, field: "status", tone: flags.fields.get("status") });
        rows.push({
          key: "shipsTo",
          label: "ships to",
          value: `${ord.address.city}, ${ord.address.state} (${ord.address.address1})`,
          field: "shipsTo",
          tone: flags.fields.get("shipsTo"),
        });
        ord.items.forEach((it) =>
          rows.push({ key: `item.${it.item_id}`, label: it.name, value: `${it.item_id} · ${opts(it.options)} · ${money(it.price)}`, tone: flags.ids.get(it.item_id) }),
        );
        const pay = ord.payment_history.find((p) => p.transaction_type === "payment");
        if (pay) rows.push({ key: "paidWith", label: "paid with", value: pay.payment_method_id });
      }
      cards.push({ anchor, argPath: a.path, title: "Order", id: a.value, rows, seenAt: o?.msg ?? null, tone });
    } else if (a.kind === "item") {
      const isNew = a.key.startsWith("new_");
      const v = findVariant(book, a.value);
      const oi = isNew ? null : findOrderItem(book, a.value, orderId);
      const rows: RecordRow[] = [];
      if (oi) {
        rows.push({ key: "product", label: "product", value: oi.item.name });
        rows.push({ key: "options", label: "options", value: opts(oi.item.options) });
        rows.push({ key: "price", label: "price paid", value: money(oi.item.price) });
      } else if (v) {
        rows.push({ key: "product", label: "product", value: v.product.name });
        rows.push({ key: "options", label: "options", value: opts(v.variant.options) });
        rows.push({ key: "price", label: "price", value: money(v.variant.price), field: "price", tone: flags.fields.get("price") });
        rows.push({ key: "available", label: "available", value: v.variant.available ? "yes" : "no" });
      }
      cards.push({
        anchor,
        argPath: a.path,
        title: isNew ? "New item" : "Item",
        id: a.value,
        rows,
        seenAt: oi?.msg ?? v?.msg ?? null,
        tone,
      });
    } else if (a.kind === "payment") {
      const p = findPayment(book, a.value);
      const rows: RecordRow[] = [];
      if (p) {
        const m = p.method;
        rows.push({ key: "source", label: "type", value: m.source.replace("_", " ") });
        if (m.source === "credit_card") rows.push({ key: "card", label: "card", value: `${m.brand} ending ${m.last_four}` });
        if (m.source === "gift_card")
          rows.push({ key: "balance", label: "balance", value: money(m.balance), field: "balance", tone: flags.fields.get("balance") });
        rows.push({ key: "owner", label: "owner", value: p.user.user_id });
      }
      cards.push({ anchor, argPath: a.path, title: "Payment method", id: a.value, rows, seenAt: p?.msg ?? null, tone });
    } else {
      const u = book.users.get(a.value);
      const rows: RecordRow[] = u
        ? [
            { key: "name", label: "name", value: `${u.value.name.first_name} ${u.value.name.last_name}` },
            { key: "address", label: "address", value: `${u.value.address.address1}, ${u.value.address.city}, ${u.value.address.state}` },
            { key: "orders", label: "orders", value: String(u.value.orders.length) },
          ]
        : [];
      cards.push({ anchor, argPath: a.path, title: "User", id: a.value, rows, seenAt: u?.msg ?? null, tone });
    }
  }
  return cards;
}
