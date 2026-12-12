"use client";
/**
 * One slide: mono eyebrow, display headline of two lines (the key phrase wrapped in <Accent>),
 * an optional aside next to the headline, a fixed 680px body for the visual and the footer
 * ("AEGIS · PROBLEM 9" and the slide number). Props: rootRef (from useSlideAnim), eyebrow,
 * lines ([first, second]), aside?, children. The headline shrinks until every line fits its
 * box, so long data driven headlines never overflow the 1920 stage.
 */
import { useLayoutEffect, useRef, type ReactNode, type RefObject } from "react";
import { Eyebrow } from "@/components/ui";
import { gsap, useGSAP, withMotion } from "@/lib/gsap";
import { useDeck } from "./DeckContext";
import s from "./slides.module.css";

const MIN_SIZE = 52;

export function Accent({ children }: { children: ReactNode }) {
  return <span className={s.accent}>{children}</span>;
}

function useFitHeadline(ref: RefObject<HTMLHeadingElement | null>, key: string) {
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const lines = Array.from(el.querySelectorAll<HTMLElement>("[data-line]"));
    const fit = () => {
      el.style.removeProperty("font-size");
      let size = Number.parseFloat(getComputedStyle(el).fontSize);
      while (size > MIN_SIZE && lines.some((l) => l.scrollWidth > el.clientWidth + 1)) {
        size -= 2;
        el.style.fontSize = `${size}px`;
      }
    };
    fit();
    void document.fonts?.ready.then(fit);
  }, [ref, key]);
}

export type SlideFrameProps = {
  rootRef: RefObject<HTMLElement | null>;
  eyebrow: string;
  lines: [ReactNode, ReactNode];
  aside?: ReactNode;
  children: ReactNode;
};

export function SlideFrame({ rootRef, eyebrow, lines, aside, children }: SlideFrameProps) {
  const { index, total } = useDeck();
  const head = useRef<HTMLHeadingElement>(null);
  const fitKey = lines.map((l) => (typeof l === "string" ? l : "node")).join("|");
  useFitHeadline(head, fitKey);

  useGSAP(
    () => {
      const el = rootRef.current;
      if (!el) return;
      return withMotion((k) => {
        if (!k) return;
        const first = el.querySelector("[data-eyebrow]");
        const ls = el.querySelectorAll("[data-line]");
        const side = el.querySelector("[data-aside]");
        if (first) gsap.from(first, { opacity: 0, y: 8, duration: 0.4, ease: "power2.out" });
        ls.forEach((l, i) => gsap.from(l, { y: 44, opacity: 0, duration: 0.7, delay: 0.05 + i * 0.1, ease: "power2.out" }));
        if (side) gsap.from(side, { opacity: 0, y: 16, duration: 0.6, delay: 0.3, ease: "power2.out" });
      });
    },
    { scope: rootRef, dependencies: [] },
  );

  return (
    <section ref={rootRef} className={s.slide}>
      <header className={s.head}>
        <div data-eyebrow>
          <Eyebrow size="slide">{eyebrow}</Eyebrow>
        </div>
        <div className={s.headRow}>
          <h1 ref={head} className={s.headline}>
            <span className={s.line} data-line>{lines[0]}</span>
            <span className={s.line} data-line>{lines[1]}</span>
          </h1>
          {aside ? <div className={s.aside} data-aside>{aside}</div> : null}
        </div>
      </header>
      <div className={s.body}>{children}</div>
      <footer className={s.foot}>
        <span>AEGIS · PROBLEM 9</span>
        <span>{index} / {total}</span>
      </footer>
    </section>
  );
}
