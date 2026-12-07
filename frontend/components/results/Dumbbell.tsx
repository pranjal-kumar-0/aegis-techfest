"use client";
/**
 * Cost vs catch, one row per system. Grey dot: share of calls that match the benchmark that
 * the system still pauses (the cost). Blue dot: share of calls that differ from the benchmark
 * that it pauses (the catch). Both have 95% interval whiskers.
 * Props:
 *   rows: DumbbellRow[]   {key, label, sub?, cost: Interval, caught: Interval} (fractions, with n)
 *   notReported?: string[]   text lines for systems left out because their samples are too small
 *   size?: "default" | "slide"   slide: 1:1 viewBox for a 760px wide card, 22px text, stacked rows (label above the dots)
 *   className?: string
 * Build rows from results with buildDumbbell() in ./dumbbellRows. Animates once when 30%
 * visible: lines draw, then dots pop. Reduced motion shows the final state.
 */
import { useRef } from "react";
import type { Interval } from "@/lib/api";
import { gsap, useGSAP, withMotion } from "@/lib/gsap";
import { onceVisible, pct } from "@/lib/inView";
import s from "./Dumbbell.module.css";

export type DumbbellRow = { key: string; label: string; sub?: string; cost: Interval; caught: Interval };
export type DumbbellProps = { rows: DumbbellRow[]; notReported?: string[]; size?: "default" | "slide"; className?: string };

type Dim = { w: number; rowH: number; r: number; fLabel: number; fSub: number; fVal: number; fAxis: number; labelW: number; reserve: number; stacked: boolean };
const DIMS: Record<"default" | "slide", Dim> = {
  default: { w: 760, rowH: 56, r: 6.5, fLabel: 13, fSub: 10.5, fVal: 12, fAxis: 10.5, labelW: 200, reserve: 190, stacked: false },
  slide: { w: 760, rowH: 100, r: 11, fLabel: 22, fSub: 22, fVal: 22, fAxis: 22, labelW: 0, reserve: 220, stacked: true },
};

export function Dumbbell({ rows, notReported = [], size = "default", className }: DumbbellProps) {
  const ref = useRef<HTMLDivElement>(null);
  const d = DIMS[size];
  const W = d.w;
  const top = d.stacked ? 48 : d.fVal * 2.6;
  const plotX = d.labelW;
  const plotW = W - d.labelW - d.reserve;
  const maxHi = Math.max(0.1, ...rows.flatMap((r) => [r.cost.hi, r.caught.hi]));
  const axisMax = Math.min(1, Math.ceil(maxHi * 10) / 10);
  const step = axisMax > 0.5 ? 0.25 : axisMax > 0.25 ? 0.1 : 0.05;
  const ticks: number[] = [];
  for (let t = 0; t <= axisMax + 1e-9; t += step) ticks.push(Math.round(t * 100) / 100);
  const x = (v: number) => plotX + (v / axisMax) * plotW;
  const plotH = rows.length * d.rowH;
  const H = top + plotH + d.fAxis * 2.4;
  const colCost = d.stacked ? W - 112 : W - 78;
  const colCaught = W;
  const sig = rows.map((r) => `${r.key}:${r.cost.est}:${r.caught.est}`).join("|");

  useGSAP(
    () => {
      const root = ref.current;
      if (!root) return;
      return withMotion((k) => {
        if (!k) return;
        const lines = root.querySelectorAll("[data-db-line]");
        const pts = root.querySelectorAll("[data-db-pt]");
        const whiskers = root.querySelectorAll("[data-db-whisker]");
        gsap.set(lines, { drawSVG: "0%" });
        gsap.set(pts, { scale: 0 });
        gsap.set(whiskers, { opacity: 0 });
        const tl = gsap.timeline({ paused: true });
        tl.to(lines, { drawSVG: "100%", duration: 0.5, stagger: 0.08, ease: "power2.out" });
        tl.to(pts, { scale: 1, duration: 0.35, stagger: 0.04, ease: "back.out(2)" }, ">-0.15");
        tl.to(whiskers, { opacity: 1, duration: 0.3 }, "<");
        return onceVisible(root, () => void tl.play());
      });
    },
    { scope: ref, dependencies: [sig, size] },
  );

  const whisker = (v: Interval, y: number) => {
    const cap = d.r * 0.8;
    return `M${x(v.lo)} ${y}H${x(v.hi)}M${x(v.lo)} ${y - cap}V${y + cap}M${x(v.hi)} ${y - cap}V${y + cap}`;
  };

  return (
    <div ref={ref} className={[s.wrap, className ?? ""].filter(Boolean).join(" ")}>
      <div className={`${s.legend} ${size === "slide" ? s.legendSlide : ""}`}>
        <span className={s.key}>
          <i className={s.dot} style={{ background: "var(--series-tool)" }} />
          Cost: pauses calls that match the benchmark
        </span>
        <span className={s.key}>
          <i className={s.dot} style={{ background: "var(--accent)" }} />
          Catch: pauses calls that differ from it
        </span>
      </div>
      <svg className={s.svg} viewBox={`0 0 ${W} ${H}`} role="img" aria-label="Cost and catch for each system, with 95 percent intervals">
        <text className={s.head} x={colCost} y={d.fVal} fontSize={d.fSub} fill="var(--ink-3)">
          cost
        </text>
        <text className={s.head} x={colCaught} y={d.fVal} fontSize={d.fSub} fill="var(--accent)">
          catch
        </text>
        <rect className={s.plot} x={plotX} y={top} width={plotW} height={plotH} rx={12} />
        {ticks.map((t) => (
          <g key={t}>
            <line className={s.grid} x1={x(t)} x2={x(t)} y1={top} y2={top + plotH} />
            <text className={s.axis} x={x(t)} y={top + plotH + d.fAxis * 1.7} fontSize={d.fAxis}>
              {Math.round(t * 100)}%
            </text>
          </g>
        ))}
        {rows.map((r, i) => {
          const y = d.stacked ? top + i * d.rowH + d.rowH - 34 : top + i * d.rowH + d.rowH / 2;
          const labelY = d.stacked ? top + i * d.rowH + 30 : y - (r.sub ? 1 : -d.fLabel * 0.35);
          return (
            <g key={r.key}>
              {i > 0 ? <line className={s.sep} x1={0} x2={W} y1={top + i * d.rowH} y2={top + i * d.rowH} /> : null}
              <text className={s.label} x={0} y={labelY} fontSize={d.fLabel}>
                {r.label}
              </text>
              {r.sub ? (
                <text className={d.stacked ? `${s.sub} ${s.subEnd}` : s.sub} x={d.stacked ? W : 0} y={d.stacked ? labelY : y + d.fSub + 4} fontSize={d.fSub}>
                  {r.sub}
                </text>
              ) : null}
              <line data-db-line className={s.link} x1={x(r.cost.est)} x2={x(r.caught.est)} y1={y} y2={y} strokeWidth={d.r * 0.9} />
              <path data-db-whisker d={whisker(r.cost, y)} fill="none" stroke="var(--ink-2)" strokeWidth={size === "slide" ? 2 : 1.3} strokeLinecap="round" />
              <path data-db-whisker d={whisker(r.caught, y)} fill="none" stroke="var(--ink)" strokeWidth={size === "slide" ? 2 : 1.3} strokeLinecap="round" />
              <circle data-db-pt className={s.pt} cx={x(r.cost.est)} cy={y} r={d.r} fill="var(--series-tool)" stroke="#fff" strokeWidth={2} />
              <circle data-db-pt className={s.pt} cx={x(r.caught.est)} cy={y} r={d.r} fill="var(--accent)" stroke="#fff" strokeWidth={2} />
              <text className={s.val} x={colCost} y={y + d.fVal * 0.36} fontSize={d.fVal}>
                {pct(r.cost.est)}
              </text>
              <text className={s.val} x={colCaught} y={y + d.fVal * 0.36} fontSize={d.fVal}>
                {pct(r.caught.est)}
              </text>
            </g>
          );
        })}
      </svg>
      {notReported.length ? (
        <ul className={`${s.notes} ${size === "slide" ? s.notesSlide : ""}`}>
          {notReported.map((t) => (
            <li key={t}>{t}</li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}
