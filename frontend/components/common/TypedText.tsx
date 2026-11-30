"use client";
import { useRef } from "react";
import { gsap, useGSAP, withMotion } from "@/lib/gsap";

type Props = {
  text: string;
  /** type the text in; false renders it at once */
  animate: boolean;
  /** seconds for the whole string at 1x */
  duration?: number;
  speed?: number;
  onDone?: () => void;
  className?: string;
};

/**
 * Types text into a span by tweening a character count. React never owns the span's text,
 * the effect writes it, so a re-render cannot duplicate or reset it.
 */
export function TypedText({ text, animate, duration, speed = 1, onDone, className }: Props) {
  const ref = useRef<HTMLSpanElement>(null);
  const done = useRef(onDone);
  done.current = onDone;

  useGSAP(
    () => {
      const el = ref.current;
      if (!el) return;
      if (!animate) {
        el.textContent = text;
        return;
      }
      const dur = (duration ?? Math.min(3.5, Math.max(0.3, text.length * 0.012))) / speed;
      withMotion((k) => {
        const state = { n: 0 };
        el.textContent = "";
        gsap.to(state, {
          n: text.length,
          duration: dur * k,
          ease: "none",
          onUpdate: () => {
            el.textContent = text.slice(0, Math.round(state.n));
          },
          onComplete: () => {
            el.textContent = text;
            done.current?.();
          },
        });
      });
    },
    { dependencies: [text, animate], scope: ref },
  );

  return (
    <span ref={ref} className={className} />
  );
}
