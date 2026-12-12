"use client";
/**
 * Single place where GSAP plugins are registered. Every animated component imports
 * gsap from here so Flip, DrawSVG and useGSAP are always registered before use.
 */
import { gsap } from "gsap";
import { Flip } from "gsap/Flip";
import { DrawSVGPlugin } from "gsap/DrawSVGPlugin";
import { useGSAP } from "@gsap/react";

gsap.registerPlugin(useGSAP, Flip, DrawSVGPlugin);

export const REDUCED = "(prefers-reduced-motion: reduce)";
export const FULL = "(prefers-reduced-motion: no-preference)";

/**
 * Runs `build` once per motion preference. `k` is 1 for full motion and 0 for reduced
 * motion, so callers multiply every duration and delay by it and tweens become instant.
 * The returned matchMedia is reverted by the surrounding useGSAP context.
 */
export function withMotion(build: (k: 0 | 1) => void | (() => void)): gsap.MatchMedia {
  const mm = gsap.matchMedia();
  mm.add({ reduce: REDUCED, full: FULL }, (ctx) => {
    const reduce = Boolean(ctx.conditions?.reduce);
    return build(reduce ? 0 : 1);
  });
  return mm;
}

export function prefersReducedMotion(): boolean {
  return typeof window !== "undefined" && window.matchMedia(REDUCED).matches;
}

export { gsap, Flip, useGSAP };
