"use client";
/**
 * Verdict and the text sent back to the agent.
 * Props:
 *  - verdict: Verdict | null (null shows a waiting state)
 *  - playKey?: the badge pops and the reason types out (40 characters per second) when this
 *    changes; clicking the reason finishes it at once
 *  - delay?: seconds to wait before the pop, so it lands after the pipeline (default 0)
 *  - size?: "default" | "slide"
 * A small mono line shows the check time (verdict.micros). "Show me the rule" lists the policy text of the deciding checks.
 */
import { useRef } from "react";
import type { Verdict } from "@/lib/api";
import { DECISION_SUB, DECISION_TONE } from "./DecisionBadge";
import { gsap, useGSAP, withMotion } from "@/lib/gsap";
import { Card } from "./Card";
import s from "./VerdictCard.module.css";

export type VerdictCardProps = { verdict: Verdict | null; playKey?: number; delay?: number; size?: "default" | "slide" };

const CPS = 40;

function rulesOf(v: Verdict): string[] {
  const failing = v.checks.filter((c) => c.status !== "pass" && c.status !== "skip" && c.policy);
  const pool = failing.length ? failing : v.checks.filter((c) => c.tier === v.decidedAt && c.policy);
  return [...new Set(pool.map((c) => c.policy as string))].slice(0, 4);
}

export function VerdictCard({ verdict, playKey = 0, delay = 0, size = "default" }: VerdictCardProps) {
  const root = useRef<HTMLDivElement>(null);
  const reason = useRef<HTMLParagraphElement>(null);
  const tween = useRef<gsap.core.Tween | null>(null);
  const text = verdict?.reasonForAgent ?? "";

  useGSAP(
    () => {
      const el = root.current;
      const out = reason.current;
      if (!el || !verdict) return;
      if (out) out.textContent = text;
      withMotion((k) => {
        if (!k) return;
        const badge = el.querySelector("[data-badge]");
        if (badge) gsap.fromTo(badge, { scale: 0.9, opacity: 0 }, { scale: 1, opacity: 1, duration: 0.3, delay, ease: "back.out(2)" });
        if (out && text) {
          out.textContent = "";
          const n = { i: 0 };
          tween.current = gsap.to(n, {
            i: text.length,
            duration: text.length / CPS,
            delay: delay + 0.2,
            ease: "none",
            onUpdate: () => {
              out.textContent = text.slice(0, Math.floor(n.i));
            },
            onComplete: () => {
              out.textContent = text;
            },
          });
        }
      });
    },
    { scope: root, dependencies: [playKey, verdict] },
  );

  const finish = () => tween.current?.progress(1);
  const tone = verdict ? DECISION_TONE[verdict.decision] : "neutral";
  const rules = verdict ? rulesOf(verdict) : [];

  return (
    <Card pad={size === "slide" ? 40 : 24} className={size === "slide" ? s.slide : undefined}>
      <div ref={root} className={s.root}>
        {verdict ? (
          <>
            <div className={`${s.panel} ${s[`panel_${tone}`]}`} data-badge>
              <span className={s.word}>{verdict.decision}</span>
              <span className={s.sub}>{DECISION_SUB[verdict.decision]}</span>
            </div>
            <div className={s.back}>
              <div className="eyebrow">Sent back to the agent</div>
              {verdict.reasonForAgent ? (
                <p ref={reason} className={s.bubble} onClick={finish} />
              ) : (
                <p className={s.nothing}>Nothing sent back. The call runs.</p>
              )}
            </div>
            <p className={s.micros}>checked in {verdict.micros.toLocaleString("en-US")} us</p>
            {rules.length ? (
              <details className={s.rule}>
                <summary>Show me the rule</summary>
                <ul>
                  {rules.map((r) => (
                    <li key={r}>{r}</li>
                  ))}
                </ul>
              </details>
            ) : null}
          </>
        ) : (
          <p className={s.wait}>The verdict appears when the conversation reaches the call.</p>
        )}
      </div>
    </Card>
  );
}
