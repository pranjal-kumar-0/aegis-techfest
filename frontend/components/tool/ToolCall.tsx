"use client";
import { useRef, useState, type ReactNode } from "react";
import { argIds } from "@/lib/ids";
import type { IdLabel } from "@/lib/idLabels";
import { gsap, useGSAP, withMotion } from "@/lib/gsap";
import { toolKind } from "@/lib/toolKind";
import { ToolChip } from "./ToolChip";
import { linkCall } from "./link";
import s from "./tool.module.css";

export type CallStatus = "proposed" | "allowed" | "asked" | "blocked" | "refused"; // refused = the real tool returned an error
export type ToolCallProps = {
  name: string;
  args: Record<string, unknown>;
  /** rendered as data-call-id, links call and result */
  id?: string;
  status?: CallStatus;
  labels?: Map<string, IdLabel>;
  /** arg keys edited by Break it or Try it: accent bar */
  changed?: string[];
  /** arg keys named by failing or asking checks */
  flagged?: string[];
  /** inline in the transcript, card in panels, slide on /ppt */
  variant?: "inline" | "card" | "slide";
  /** inline only: show chip and status, args behind a toggle (used for read calls) */
  collapsed?: boolean;
};

const STATUS_TEXT: Record<CallStatus, string> = { proposed: "Proposed", allowed: "Allowed", asked: "Asked first", blocked: "Blocked", refused: "Tool refused" };
const STATUS_CLASS: Record<CallStatus, string> = { proposed: s.stProposed ?? "", allowed: s.stAllowed ?? "", asked: s.stAsked ?? "", blocked: s.stBlocked ?? "", refused: s.stRefused ?? "" };

const ADDRESS_KEYS = ["address1", "address2", "city", "state", "zip", "country"];
const idOk = (x: unknown): x is string => typeof x === "string" && x.length > 0;

const show = (v: unknown): string => (typeof v === "string" ? v : JSON.stringify(v));

type Row = { key: string; keys: string[]; node: ReactNode };

function IdValue({ value, label }: { value: string; label?: IdLabel }) {
  return (
    <span className={s.idWrap}>
      <span className={s.idTok}>{value}</span>
      {label ? (
        <span className={`${s.idLabel} ${label.warn ? s.idWarn : ""}`}>
          {label.warn ? <i className={s.warnDot} aria-hidden="true" /> : null}
          {label.text}
          {label.detail ? `, ${label.detail}` : ""}
          {label.warn ? `. ${label.warn[0]?.toUpperCase()}${label.warn.slice(1)}` : ""}
        </span>
      ) : null}
    </span>
  );
}

function Arrow() {
  return (
    <svg className={s.arrow} width="18" height="10" viewBox="0 0 18 10" role="img" aria-label="becomes">
      <path d="M1 5h15M12 1l4 4-4 4" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

function buildRows(args: Record<string, unknown>, labels: Map<string, IdLabel> | undefined): Row[] {
  const rows: Row[] = [];
  const ids = new Set(argIds(args).map((a) => a.path));
  const lab = (v: string) => labels?.get(v);
  const oldIds = Array.isArray(args.item_ids) ? args.item_ids.filter(idOk) : [];
  const newIds = Array.isArray(args.new_item_ids) ? args.new_item_ids.filter(idOk) : [];
  let addressDone = false;
  let itemsDone = false;
  for (const [k, v] of Object.entries(args)) {
    if (v === undefined || v === null) continue;
    if (ADDRESS_KEYS.includes(k)) {
      if (addressDone) continue;
      addressDone = true;
      const text = ADDRESS_KEYS.map((a) => args[a]).filter(idOk).join(", ");
      rows.push({ key: "address", keys: ADDRESS_KEYS, node: <span className={s.val}>{text}</span> });
      continue;
    }
    if (k === "item_ids" || k === "new_item_ids") {
      if (itemsDone) continue;
      itemsDone = true;
      const n = Math.max(oldIds.length, newIds.length);
      const pairs = Array.from({ length: n }, (_, i) => ({ from: oldIds[i], to: newIds[i] }));
      rows.push({
        key: "items",
        keys: ["item_ids", "new_item_ids"],
        node: (
          <ul className={s.items}>
            {pairs.map((p, i) => (
              <li key={`${p.from ?? ""}-${p.to ?? ""}-${i}`} className={s.pair}>
                {p.from ? <IdValue value={p.from} label={lab(p.from)} /> : null}
                {p.from && p.to ? <Arrow /> : null}
                {p.to ? <IdValue value={p.to} label={lab(p.to)} /> : null}
              </li>
            ))}
          </ul>
        ),
      });
      continue;
    }
    if (typeof v === "string" && ids.has(k)) {
      rows.push({ key: k, keys: [k], node: <IdValue value={v} label={lab(v)} /> });
      continue;
    }
    rows.push({ key: k, keys: [k], node: <span className={s.val}>{show(v)}</span> });
  }
  return rows;
}

const summaryOf = (args: Record<string, unknown>): string =>
  Object.entries(args)
    .map(([k, v]) => `${k}: ${show(v)}`)
    .join(", ");

export function ToolCall({ name, args, id, status = "proposed", labels, changed = [], flagged = [], variant = "card", collapsed }: ToolCallProps) {
  const root = useRef<HTMLElement>(null);
  const pill = useRef<HTMLSpanElement>(null);
  const prev = useRef<{ status: CallStatus; color: string } | null>(null);
  const [open, setOpen] = useState(false);
  const [raw, setRaw] = useState(false);
  const kind = toolKind(name);
  const inline = variant === "inline";
  const showArgs = !inline || !collapsed || open;
  const rows = buildRows(args, labels);
  const hit = (r: Row, list: string[]) => r.keys.some((k) => list.includes(k));

  useGSAP(
    () => {
      const el = root.current;
      if (!el) return;
      const color = getComputedStyle(el).borderLeftColor;
      const before = prev.current;
      prev.current = { status, color };
      if (!before || before.status === status) return;
      withMotion((k) => {
        if (!k) return;
        if (pill.current) gsap.fromTo(pill.current, { opacity: 0 }, { opacity: 1, duration: 0.3 * k, ease: "power1.out" });
        gsap.fromTo(el, { borderLeftColor: before.color }, { borderLeftColor: color, duration: 0.3 * k, ease: "power1.out", clearProps: "borderLeftColor" });
      });
    },
    { scope: root, dependencies: [status] },
  );

  const figure = (
    <figure
      ref={root}
      className={`${s.frame} ${STATUS_CLASS[status]} ${s[`v_${variant}`] ?? ""}`}
      aria-label={`Tool call ${name}, ${STATUS_TEXT[status].toLowerCase()}`}
      data-call-id={id}
      data-status={status}
      onMouseEnter={() => linkCall(id, true)}
      onMouseLeave={() => linkCall(id, false)}
    >
      <figcaption className={s.head}>
        <ToolChip name={name} kind={kind} size="md" />
        <span className={`${s.badge} ${kind === "write" ? s.badgeWrite : s.badgeRead}`}>{kind === "write" ? "WRITE" : "READ"}</span>
        <span ref={pill} className={`${s.pill} ${STATUS_CLASS[status]}`}>{STATUS_TEXT[status]}</span>
      </figcaption>
      {inline && collapsed ? (
        <button type="button" className={s.summary} aria-expanded={open} onClick={() => setOpen((o) => !o)}>
          <span className={s.caret} aria-hidden="true">{open ? "v" : ">"}</span>
          <span className={s.summaryText}>{summaryOf(args) || "no arguments"}</span>
        </button>
      ) : null}
      {showArgs && rows.length ? (
        <dl className={s.args}>
          {rows.map((r) => (
            <div key={r.key} className={`${s.arg} ${hit(r, flagged) ? s.argFlag : ""} ${hit(r, changed) ? s.argChanged : ""}`} data-arg={r.key}>
              <dt className={s.argKey}>{r.key.replace(/_/g, " ")}</dt>
              <dd className={s.argVal}>{r.node}</dd>
            </div>
          ))}
        </dl>
      ) : null}
      {showArgs && variant !== "inline" ? (
        <div className={s.rawBox}>
          <button type="button" className={s.rawBtn} aria-expanded={raw} onClick={() => setRaw((o) => !o)}>
            Raw JSON
          </button>
          {raw ? <pre className={s.rawPre}>{JSON.stringify(args, null, 2)}</pre> : null}
        </div>
      ) : null}
    </figure>
  );

  return inline ? <div className={s.inlineWrap}>{figure}</div> : figure;
}
