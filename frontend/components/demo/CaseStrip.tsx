"use client";
/**
 * Six case cards, each a title and the tool name. Props: cases, active (key), onSelect(key). A highlight panel slides to the
 * selected card (instant under reduced motion). Cards are real buttons.
 */
import { useRef } from "react";
import type { CaseKey, DemoCase } from "@/lib/cases";
import { gsap, useGSAP, withMotion } from "@/lib/gsap";
import { MonoTag, DECISION_TONE } from "@/components/ui";
import { ToolChip } from "@/components/tool/ToolChip";
import s from "./CaseStrip.module.css";

export type CaseStripProps = { cases: DemoCase[]; active: CaseKey; onSelect: (k: CaseKey) => void };

export function CaseStrip({ cases, active, onSelect }: CaseStripProps) {
  const root = useRef<HTMLDivElement>(null);
  const first = useRef(true);

  useGSAP(
    () => {
      const place = (animate: boolean, k: number) => {
        const el = root.current;
        const btn = el?.querySelector<HTMLElement>(`[data-case='${active}']`);
        const hl = el?.querySelector<HTMLElement>("[data-hl]");
        if (!btn || !hl) return;
        const to = { x: btn.offsetLeft, y: btn.offsetTop, width: btn.offsetWidth, height: btn.offsetHeight };
        if (!animate) gsap.set(hl, { ...to, opacity: 1 });
        else gsap.to(hl, { ...to, duration: 0.4 * k, ease: "power3.out" });
      };
      withMotion((k) => {
        place(!first.current, k);
        first.current = false;
        const onResize = () => place(false, k);
        window.addEventListener("resize", onResize);
        return () => window.removeEventListener("resize", onResize);
      });
    },
    { scope: root, dependencies: [active] },
  );

  return (
    <div ref={root} className={s.strip} role="group" aria-label="Pick a case">
      <i className={s.hl} data-hl aria-hidden="true" />
      {cases.map((c) => (
        <button key={c.key} type="button" className={`${s.card} ${c.key === active ? s.on : ""}`} data-case={c.key} aria-pressed={c.key === active} onClick={() => onSelect(c.key)}>
          <span className={s.top}>
            <span className={s.letter}>{c.key}</span>
            <span className={s.tags}>
              <MonoTag tone="accent">{c.kind === "real" ? "Real" : "Edited call"}</MonoTag>
              <MonoTag tone={DECISION_TONE[c.expected.decision]} dot>{c.expected.decision}</MonoTag>
            </span>
          </span>
          <span className={s.title}>{c.title}</span>
          <ToolChip name={c.tool} kind="write" size="sm" />
        </button>
      ))}
    </div>
  );
}
