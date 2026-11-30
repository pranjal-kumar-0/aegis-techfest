/**
 * Stat tile. Props: label, value (number counts up, string renders as is), unit?, tone?
 * ("allow" | "ask" | "block" | "accent" colours the number), delta? (bold first caption
 * segment), caption? (rest of the caption, joined with " · "), interval? ({lo, hi, n} in the
 * same units as value, adds "95% CI lo to hi · n N"), decimals? (digits for numeric value and
 * interval, default 0), size? ("default" | "slide", slide uses 96px numbers).
 */
import type { ReactNode } from "react";
import { CountUp } from "./CountUp";
import s from "./ui.module.css";

export type StatTileProps = {
  label: ReactNode;
  value: number | string;
  unit?: string;
  tone?: "allow" | "ask" | "block" | "accent";
  delta?: ReactNode;
  caption?: ReactNode;
  interval?: { lo: number; hi: number; n: number };
  decimals?: number;
  size?: "default" | "slide";
};

export function StatTile({ label, value, unit, tone, delta, caption, interval, decimals = 0, size = "default" }: StatTileProps) {
  const fixed = (x: number) => x.toLocaleString("en-US", { minimumFractionDigits: decimals, maximumFractionDigits: decimals });
  const parts: ReactNode[] = [];
  if (delta) parts.push(<b key="d">{delta}</b>);
  if (interval) parts.push(`95% CI ${fixed(interval.lo)} to ${fixed(interval.hi)}`, `n ${interval.n.toLocaleString("en-US")}`);
  if (caption) parts.push(caption);
  const cls = [s.tile, size === "slide" ? s.tileSlide : ""].filter(Boolean).join(" ");
  return (
    <div className={cls}>
      <div className={s.tileLabel}>{label}</div>
      <div className={`${s.tileValue} ${tone ? s[`tone_${tone}`] : ""}`}>
        {typeof value === "number" ? <CountUp value={value} decimals={decimals} /> : <span>{value}</span>}
        {unit ? <span className={s.tileUnit}>{unit}</span> : null}
      </div>
      {parts.length ? (
        <div className={s.tileCap}>
          {parts.map((p, i) => (
            <span key={i}>
              {i > 0 ? " · " : ""}
              {p}
            </span>
          ))}
        </div>
      ) : null}
    </div>
  );
}
