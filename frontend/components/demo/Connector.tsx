"use client";
/**
 * Fixed overlay that draws a curve from the compare card's first row (data-connect-source) to
 * the highlighted quote in the conversation (data-primary-mark). Props: drawKey (draws again
 * when it changes), delay (seconds before drawing), tone ("allow" | "ask" | "block").
 * The path is recomputed on scroll and resize and hidden while either end is off screen.
 */
import { useEffect, useRef } from "react";
import { gsap, useGSAP, withMotion } from "@/lib/gsap";

export type ConnectorProps = { drawKey: number; delay?: number; tone: "allow" | "ask" | "block" };

const COLOR = { allow: "#0f8a5f", ask: "#c27100", block: "#d6382b" } as const;

export function Connector({ drawKey, delay = 0, tone }: ConnectorProps) {
  const svg = useRef<SVGSVGElement>(null);
  const path = useRef<SVGPathElement>(null);

  const update = useRef(() => {});
  update.current = () => {
    const el = svg.current;
    const p = path.current;
    if (!el || !p) return;
    const src = document.querySelector("[data-connect-source]");
    const dst = document.querySelector("[data-primary-mark]");
    const box = document.querySelector("[data-chat-scroll]");
    if (!src || !dst || !box) {
      el.style.visibility = "hidden";
      return;
    }
    const a = src.getBoundingClientRect();
    const b = dst.getBoundingClientRect();
    const c = box.getBoundingClientRect();
    const vh = window.innerHeight;
    const ok = a.top >= 0 && a.bottom <= vh && b.top >= Math.max(c.top, 0) && b.bottom <= Math.min(c.bottom, vh);
    el.style.visibility = ok ? "visible" : "hidden";
    if (!ok) return;
    const sx = a.left + 2;
    const sy = a.top + Math.min(24, a.height / 2);
    const ex = b.right + 3;
    const ey = b.top + b.height / 2;
    const pull = Math.max(30, Math.abs(sx - ex) / 2);
    p.setAttribute("d", `M${sx} ${sy}C${sx - pull} ${sy} ${ex + pull} ${ey} ${ex} ${ey}`);
  };

  useEffect(() => {
    let raf = 0;
    const run = () => {
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(() => update.current());
    };
    window.addEventListener("scroll", run, true);
    window.addEventListener("resize", run);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener("scroll", run, true);
      window.removeEventListener("resize", run);
    };
  }, []);

  useGSAP(
    () => {
      const p = path.current;
      if (!p || !drawKey) return;
      gsap.set(p, { opacity: 0 });
      withMotion((k) => {
        gsap.delayedCall(delay * k, () => {
          update.current();
          gsap.fromTo(
            p,
            { drawSVG: "0%", opacity: 1 },
            {
              drawSVG: "100%",
              opacity: 1,
              duration: 0.6 * k,
              ease: "power2.out",
              onComplete: () => {
                gsap.set(p, { clearProps: "strokeDasharray,strokeDashoffset" });
                update.current();
              },
            },
          );
        });
      });
    },
    { scope: svg, dependencies: [drawKey] },
  );

  return (
    <svg ref={svg} aria-hidden="true" style={{ position: "fixed", inset: 0, width: "100%", height: "100%", pointerEvents: "none", zIndex: 4, visibility: "hidden" }}>
      <path ref={path} d="M0 0" fill="none" stroke={COLOR[tone]} strokeWidth={2} strokeLinecap="round" strokeDasharray="1 0" opacity={0} />
    </svg>
  );
}
