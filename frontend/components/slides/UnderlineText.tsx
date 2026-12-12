"use client";
/**
 * Draws a red rule under the first occurrence of `text` inside `host` (a positioned element
 * that contains the text, for example a call card wrapper). The rule is measured after fonts
 * load, corrected for the stage scale, and drawn left to right after `delay` seconds. Reduced
 * motion shows it drawn. Props: host (ref), text, delay?, tone? ("block" default).
 */
import { useRef, useState, type RefObject } from "react";
import { gsap, useGSAP, withMotion } from "@/lib/gsap";
import s from "./visuals.module.css";

type Box = { left: number; top: number; width: number };

function locate(host: HTMLElement, text: string): Box | null {
  const walker = document.createTreeWalker(host, NodeFilter.SHOW_TEXT);
  for (let n = walker.nextNode(); n; n = walker.nextNode()) {
    const at = n.textContent?.indexOf(text) ?? -1;
    if (at < 0) continue;
    const range = document.createRange();
    range.setStart(n, at);
    range.setEnd(n, at + text.length);
    const r = range.getBoundingClientRect();
    const h = host.getBoundingClientRect();
    const scale = h.width / host.offsetWidth || 1;
    return { left: (r.left - h.left) / scale, top: (r.bottom - h.top) / scale, width: r.width / scale };
  }
  return null;
}

export function UnderlineText({ host, text, delay = 0, tone = "block" }: { host: RefObject<HTMLElement | null>; text: string; delay?: number; tone?: "block" | "ask" }) {
  const [box, setBox] = useState<Box | null>(null);
  const rule = useRef<HTMLElement>(null);

  useGSAP(
    () => {
      const el = host.current;
      if (!el) return;
      let live = true;
      const place = () => live && setBox(locate(el, text));
      place();
      void document.fonts?.ready.then(place);
      return () => {
        live = false;
      };
    },
    { dependencies: [text] },
  );

  useGSAP(
    () => {
      const el = rule.current;
      if (!el || !box) return;
      return withMotion((k) => {
        if (!k) return;
        gsap.from(el, { scaleX: 0, transformOrigin: "0 50%", duration: 0.5, delay, ease: "power2.out" });
      });
    },
    { dependencies: [box?.left, box?.top, box?.width], revertOnUpdate: true },
  );

  if (!box) return null;
  return <i ref={rule} className={`${s.rule} ${s[`rule_${tone}`]}`} style={{ left: box.left, top: box.top + 2, width: box.width }} />;
}
