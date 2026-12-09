import type { Expanded } from "@/lib/api";
import s from "./audit.module.css";

const KIND: Record<string, string> = {
  order: "Order",
  order_item: "Item in the order",
  new_item: "New item",
  payment_method: "Payment method",
  user_address: "User",
};

function flat(v: unknown): string {
  if (v === null || v === undefined) return "";
  if (typeof v !== "object") return String(v);
  if (Array.isArray(v)) return v.map(flat).join("; ");
  return Object.entries(v as Record<string, unknown>)
    .map(([k, x]) => `${k} ${flat(x)}`)
    .join(", ");
}

function Rows({ data }: { data: Record<string, unknown> }) {
  return (
    <dl className={s.rows}>
      {Object.entries(data).map(([k, v]) =>
        k === "items" && Array.isArray(v) ? (
          v.map((it, i) => (
            <div key={`${k}${i}`} className={s.row}>
              <dt>{i === 0 ? "items" : ""}</dt>
              <dd>{flat(it)}</dd>
            </div>
          ))
        ) : (
          <div key={k} className={s.row}>
            <dt>{k.replace(/_/g, " ")}</dt>
            <dd>{flat(v)}</dd>
          </div>
        ),
      )}
    </dl>
  );
}

export function ExpandedRecords({ records }: { records: Expanded[] }) {
  if (!records.length) return <p className="muted">No IDs in this call.</p>;
  return (
    <div className={s.records}>
      {records.map((r) => (
        <div key={`${r.kind}:${r.id}`} className={s.record}>
          <div className={s.recordHead}>
            <span className="muted">{KIND[r.kind] ?? r.kind}</span>
            <span className={s.recordId}>{r.id}</span>
          </div>
          <Rows data={r.data} />
        </div>
      ))}
    </div>
  );
}
