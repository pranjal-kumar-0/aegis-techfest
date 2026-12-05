"use client";
/** Hero strip: display headline and one sentence. No props. */
import { useRef } from "react";
import { gsap, useGSAP, withMotion } from "@/lib/gsap";
import s from "./Hero.module.css";

export function Hero() {
  const root = useRef<HTMLElement>(null);
  useGSAP(
    () => {
      withMotion((k) => {
        if (!k) return;
        const lines = root.current?.querySelectorAll("[data-hero-line]");
        if (lines?.length) gsap.from(lines, { y: 28, opacity: 0, duration: 0.7, stagger: 0.1, ease: "power3.out" });
        gsap.from("[data-hero-fade]", { y: 16, opacity: 0, duration: 0.5, stagger: 0.06, delay: 0.3, ease: "power2.out" });
      });
    },
    { scope: root },
  );
  return (
    <section ref={root} className={s.hero}>
      <div className={s.copy}>
        <h1 className="display">
          <span className={s.line} data-hero-line>Check the call.</span>
          <span className={`${s.line} accent`} data-hero-line>Before it runs.</span>
        </h1>
        <p className={s.lede} data-hero-fade>
          Aegis checks an agent&apos;s write call against the database and the conversation, then allows it, asks first, or blocks it.
        </p>
      </div>
    </section>
  );
}
