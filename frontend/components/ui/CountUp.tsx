"use client";
/**
 * Counts a number from zero to `value` once on mount (0.9 s, power1.out, instant under
 * reduced motion). Props: value, format? (defaults to en-US with `decimals` digits),
 * decimals? (default 0), duration? (seconds, default 0.9). Renders a span with tabular numbers.
 */
import { useRef } from "react";
import { gsap, useGSAP, withMotion } from "@/lib/gsap";

export type CountUpProps = {
  value: number;
  format?: (x: number) => string;
  decimals?: number;
  duration?: number;
};

export function CountUp({ value, format, decimals = 0, duration = 0.9 }: CountUpProps) {
  const ref = useRef<HTMLSpanElement>(null);
  const fmt = (x: number) => (format ? format(x) : x.toLocaleString("en-US", { minimumFractionDigits: decimals, maximumFractionDigits: decimals }));
  useGSAP(
    () => {
      const el = ref.current;
      if (!el) return;
      withMotion((k) => {
        const state = { v: 0 };
        gsap.to(state, {
          v: value,
          duration: duration * k,
          ease: "power1.out",
          onUpdate: () => {
            el.textContent = fmt(state.v);
          },
          onComplete: () => {
            el.textContent = fmt(value);
          },
        });
      });
    },
    { scope: ref, dependencies: [value] },
  );
  return (
    <span ref={ref} style={{ fontVariantNumeric: "tabular-nums" }}>
      {fmt(value)}
    </span>
  );
}
