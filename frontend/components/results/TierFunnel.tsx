"use client";
/**
 * Where calls are decided. Props:
 *   decidedAt: RealSplit["decidedAt"]   per tier counts of allow, ask and block
 *   errored: number                     meta.writesErrored
 *   reproduced: {reproduced, total}     findings.toolRejectionsReproduced
 * One stacked bar per tier, widths proportional to the largest tier. Segments grow from the
 * left once when 30% visible; reduced motion shows the final state.
 */
import { useRef } from "react";
import type { RealSplit } from "@/lib/api";
import { gsap, useGSAP, withMotion } from "@/lib/gsap";
import { onceVisible } from "@/lib/inView";
import { MonoTag } from "@/components/ui";
import { TIER_QUESTIONS } from "@/lib/plain";
import type { Tier } from "@/lib/api";
import s from "./results.module.css";

export type TierFunnelProps = { decidedAt: RealSplit["decidedAt"]; errored: number; reproduced: { reproduced: number; total: number } };

const TIERS: Tier[] = [0, 1, 2, 3];
const SEGS = [
  { key: "allow", label: "allow", color: "var(--allow)" },
  { key: "ask", label: "ask", color: "var(--ask)" },
  { key: "block", label: "block", color: "var(--block)" },
] as const;
const num = (n: number) => n.toLocaleString("en-US");

export function TierFunnel({ decidedAt, errored, reproduced }: TierFunnelProps) {
  const ref = useRef<HTMLDivElement>(null);
  const tiers = TIERS.map((t) => {
    const row = decidedAt[String(t) as "0"];
    return { t, row, total: SEGS.reduce((a, g) => a + row[g.key], 0) };
  });
  const max = Math.max(1, ...tiers.map((r) => r.total));
  const sig = tiers.map((r) => r.total).join(",");

  useGSAP(
    () => {
      const root = ref.current;
      if (!root) return;
      return withMotion((k) => {
        if (!k) return;
        const bars = root.querySelectorAll("[data-fn-bar]");
        gsap.set(bars, { scaleX: 0 });
        const tl = gsap.timeline({ paused: true });
        tl.to(bars, { scaleX: 1, duration: 0.7, stagger: 0.12, ease: "power2.out" });
        return onceVisible(root, () => void tl.play());
      });
    },
    { scope: ref, dependencies: [sig] },
  );

  return (
    <div ref={ref} className={s.funnel}>
      <div className={s.funnelLegend}>
        {SEGS.map((g) => (
          <span key={g.key} className={s.funnelKey}>
            <i style={{ background: g.color }} />
            {g.label}
          </span>
        ))}
      </div>
      {tiers.map(({ t, row, total }) => {
        return (
          <div key={t} className={s.funnelRow}>
            <div className={s.funnelName}>
              <MonoTag tone={t === 3 ? "neutral" : "accent"}>T{t}</MonoTag>
              <span>{TIER_QUESTIONS[t]}</span>
            </div>
            <div className={s.funnelTrack}>
              {total > 0 ? (
                <div data-fn-bar className={s.funnelBar} style={{ width: `${(total / max) * 100}%` }}>
                  {SEGS.map((g) => (row[g.key] > 0 ? <span key={g.key} className={s.funnelSeg} style={{ flexGrow: row[g.key], background: g.color }} title={`${g.label} ${num(row[g.key])}`} /> : null))}
                </div>
              ) : (
                <span className={s.funnelNone}>{t === 3 ? "not built yet" : "none decided here"}</span>
              )}
            </div>
            <div className={s.funnelCount}>
              <b>{num(total)}</b>
              <span>{total > 0 ? SEGS.filter((g) => row[g.key] > 0).map((g) => `${g.label} ${num(row[g.key])}`).join(" · ") : ""}</span>
            </div>
          </div>
        );
      })}
      <p className={s.note}>
        {num(errored)} calls were already rejected by the real tool. The first two tiers reproduce {num(reproduced.reproduced)} of {num(reproduced.total)} of them.
      </p>
    </div>
  );
}
