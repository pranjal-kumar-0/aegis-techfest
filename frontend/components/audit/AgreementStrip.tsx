import type { Agreement } from "@/lib/api";
import { LABELS } from "@/lib/labels";
import s from "./audit.module.css";

/** Agreement between the two most active labellers, as reported by the backend. */
export function AgreementStrip({ data }: { data: Agreement | null }) {
  if (!data) return null;
  const total = Object.values(data.counts).reduce((a, b) => a + b, 0);
  return (
    <div className={s.agreement}>
      <span>
        <span className="muted">labels </span>
        {total}
      </span>
      {LABELS.map((l) => (data.counts[l] ? (
        <span key={l} className={s.countPill}>
          {l.toLowerCase()} {data.counts[l]}
        </span>
      ) : null))}
      <span>
        <span className="muted">Cohen&apos;s kappa </span>
        {data.kappa === null ? "needs two labellers" : `${data.kappa.toFixed(2)} on ${data.sharedUnits} shared (${data.labellers.join(", ")})`}
      </span>
      {data.needsAdjudication.length ? (
        <span className={s.warn}>{data.needsAdjudication.length} need adjudication</span>
      ) : null}
    </div>
  );
}
