"use client";
import { useRef, type RefObject } from "react";
import { gsap, useGSAP, withMotion } from "@/lib/gsap";
import { useDeck } from "./DeckContext";

export type AnimArgs = { tl: gsap.core.Timeline; root: HTMLElement; q: (s: string) => HTMLElement[] };

/**
 * Standard slide body entry: elements marked data-r reveal in order (y 16 to 0, opacity, 80 ms
 * stagger) after the headline. `build` appends slide specific steps to the same timeline.
 * `ready` is false while the slide waits for data: the effect runs again when it turns true, so
 * content that only exists after loading animates too. Under prefers-reduced-motion nothing runs
 * and the final state is shown. A navigation key pressed mid animation calls the skip function,
 * which jumps this timeline to its end.
 */
export function useSlideAnim(ready = true, build?: (a: AnimArgs) => void): RefObject<HTMLElement | null> {
  const root = useRef<HTMLElement | null>(null);
  const { setSkip } = useDeck();

  useGSAP(
    () => {
      const el = root.current;
      if (!el) return;
      const q = (s: string): HTMLElement[] => Array.from(el.querySelectorAll<HTMLElement>(s));
      return withMotion((k) => {
        if (!k) return;
        const tl = gsap.timeline({ defaults: { ease: "power2.out" } });
        tl.from(q("[data-r]"), { y: 16, opacity: 0, duration: 0.5, stagger: 0.08 }, 0.3);
        if (ready) build?.({ tl, root: el, q });
        setSkip(() => {
          if (tl.progress() >= 1) return false;
          tl.progress(1);
          return true;
        });
        return () => setSkip(null);
      });
    },
    { scope: root, dependencies: [ready] },
  );

  return root;
}
