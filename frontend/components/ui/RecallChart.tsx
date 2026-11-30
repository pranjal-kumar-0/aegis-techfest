"use client";
/**
 * Grouped horizontal bars: how often each guard catches each kind of synthetic edit.
 * Props:
 *   rows: SyntheticRow[]     rows from results.synthetic (any order, missing kinds are skipped)
 *   size?: "default" | "slide"   slide: 1:1 viewBox for a 904px wide plot, 22px text, thicker bars, n under the row label
 *   className?: string
 * Bars per group: tool checks, Aegis T0+T1, Aegis full (the no-guard system is 0% by
 * definition and is left out). Each bar has a 95% interval whisker, a value label at the end
 * and the number of edits (n) at the right. Animates once when 30% visible: bars grow, then
 * whiskers open. Reduced motion shows the final state.
 */
import { useRef } from "react";
import type { SyntheticRow, SystemName } from "@/lib/api";
import { gsap, useGSAP, withMotion } from "@/lib/gsap";
import { onceVisible, pct } from "@/lib/inView";
import { MUTATION_NAMES, MUTATION_ORDER } from "@/lib/plain";
import s from "./RecallChart.module.css";

export type RecallChartProps = { rows: SyntheticRow[]; size?: "default" | "slide"; className?: string };

const SERIES: { key: Exclude<SystemName, "no_guard">; label: string; color: string }[] = [
  { key: "tool_checks", label: "Tool checks alone", color: "var(--series-tool)" },
  { key: "aegis_t0_t1", label: "Aegis, first two tiers", color: "var(--series-t01)" },
  { key: "aegis_full", label: "Aegis, all checks", color: "var(--series-full)" },
];

type Dim = { w: number; barH: number; gap: number; pad: number; labelW: number; reserve: number; fLabel: number; fVal: number; fAxis: number; fN: number; nUnder: boolean };
const DIMS: Record<"default" | "slide", Dim> = {
  default: { w: 1000, barH: 10, gap: 5, pad: 18, labelW: 205, reserve: 150, fLabel: 13.5, fVal: 11.5, fAxis: 11, fN: 11, nUnder: false },
  slide: { w: 904, barH: 17, gap: 4, pad: 12, labelW: 356, reserve: 100, fLabel: 22, fVal: 22, fAxis: 22, fN: 22, nUnder: true },
};
const TICKS = [0, 0.25, 0.5, 0.75, 1];

export function RecallChart({ rows, size = "default", className }: RecallChartProps) {
  const ref = useRef<HTMLDivElement>(null);
  const d = DIMS[size];
  const W = d.w;
  const ordered = MUTATION_ORDER.map((m) => rows.find((r) => r.mutation === m)).filter((r): r is SyntheticRow => Boolean(r));
  const plotX = d.labelW;
  const plotW = W - d.labelW - d.reserve;
  const x = (v: number) => plotX + v * plotW;
  const groupH = SERIES.length * d.barH + (SERIES.length - 1) * d.gap + d.pad * 2;
  const plotH = groupH * ordered.length;
  const H = plotH + d.fAxis * 2.4;
  const sig = ordered.map((r) => `${r.mutation}:${r.recall.aegis_full.est}`).join("|");

  useGSAP(
    () => {
      const root = ref.current;
      if (!root) return;
      return withMotion((k) => {
        if (!k) return;
        const bars = root.querySelectorAll("[data-rc-bar]");
        const whiskers = root.querySelectorAll("[data-rc-whisker]");
        const vals = root.querySelectorAll("[data-rc-val]");
        gsap.set(bars, { scaleX: 0 });
        gsap.set(whiskers, { scaleX: 0, opacity: 0 });
        gsap.set(vals, { opacity: 0 });
        const tl = gsap.timeline({ paused: true });
        tl.to(bars, { scaleX: 1, duration: 0.6, stagger: 0.04, ease: "power2.out" });
        tl.to(whiskers, { scaleX: 1, opacity: 1, duration: 0.3, stagger: 0.015, ease: "power2.out" }, ">-0.1");
        tl.to(vals, { opacity: 1, duration: 0.3, stagger: 0.015 }, "<");
        return onceVisible(root, () => void tl.play());
      });
    },
    { scope: ref, dependencies: [sig, size] },
  );

  return (
    <div ref={ref} className={[s.wrap, className ?? ""].filter(Boolean).join(" ")}>
      <div className={`${s.legend} ${size === "slide" ? s.legendSlide : ""}`}>
        {SERIES.map((e) => (
          <span key={e.key} className={s.key}>
            <i className={s.swatch} style={{ background: e.color }} />
            {e.label}
          </span>
        ))}
      </div>
      <svg className={s.svg} viewBox={`0 0 ${W} ${H}`} role="img" aria-label="Share of synthetic edits each guard catches, with 95 percent intervals">
        <rect className={s.plot} x={plotX} y={0} width={plotW} height={plotH} rx={12} />
        {TICKS.map((t) => (
          <g key={t}>
            <line className={t === 0 ? s.gridZero : s.grid} x1={x(t)} x2={x(t)} y1={0} y2={plotH} />
            <text className={s.axis} x={x(t)} y={plotH + d.fAxis * 1.7} fontSize={d.fAxis}>
              {t * 100}%
            </text>
          </g>
        ))}
        {ordered.map((r, gi) => {
          const top = gi * groupH;
          return (
            <g key={r.mutation}>
              {gi > 0 ? <line className={s.sep} x1={0} x2={W} y1={top} y2={top} /> : null}
              <text className={s.label} x={0} y={d.nUnder ? top + groupH / 2 - 3 : top + groupH / 2 + d.fLabel * 0.35} fontSize={d.fLabel}>
                {MUTATION_NAMES[r.mutation] ?? r.mutation}
              </text>
              <text className={d.nUnder ? `${s.n} ${s.nStart}` : s.n} x={d.nUnder ? 0 : W} y={d.nUnder ? top + groupH / 2 + d.fN + 1 : top + groupH / 2 + d.fN * 0.35} fontSize={d.fN}>
                n {r.n.toLocaleString("en-US")}
              </text>
              {SERIES.map((e, si) => {
                const v = r.recall[e.key];
                const y = top + d.pad + si * (d.barH + d.gap);
                const mid = y + d.barH / 2;
                const cap = d.barH * 0.32;
                const wd = `M${x(v.lo)} ${mid}H${x(v.hi)}M${x(v.lo)} ${mid - cap}V${mid + cap}M${x(v.hi)} ${mid - cap}V${mid + cap}`;
                return (
                  <g key={e.key}>
                    <rect data-rc-bar className={s.bar} x={plotX} y={y} width={Math.max(v.est * plotW, 1)} height={d.barH} rx={3} fill={e.color} />
                    <path data-rc-whisker className={s.whisker} d={wd} fill="none" stroke="var(--ink)" strokeWidth={size === "slide" ? 2 : 1.4} strokeLinecap="round" />
                    <text data-rc-val className={s.val} x={x(v.hi) + 8} y={mid + d.fVal * 0.36} fontSize={d.fVal}>
                      {pct(v.est)}
                    </text>
                  </g>
                );
              })}
            </g>
          );
        })}
      </svg>
    </div>
  );
}
