"use client";
/**
 * One lane of the Pipeline. Props: tier, state ("explain" shows the plain caption only, "run"
 * shows the checks, "skip" is a tier that was not needed, "unbuilt" is the dashed careful review
 * lane), checks (non-skip checks of this tier), tone (lane ring colour), count? (caption under
 * the lane in explainer mode), message(check) (display text of a check message).
 */
import { useState, type ReactNode } from "react";
import type { Check, Tier } from "@/lib/api";
import { TIER_QUESTIONS } from "@/lib/plain";
import { MonoTag } from "./MonoTag";
import s from "./Pipeline.module.css";

export type LaneState = "explain" | "run" | "skip" | "unbuilt";
export type LaneTone = "allow" | "ask" | "block" | "none";

function Glyph({ status }: { status: Check["status"] }) {
  const cls = `${s.glyph} ${status === "pass" ? s.gPass : status === "fail" ? s.gFail : s.gAsk}`;
  return (
    <svg className={cls} data-glyph viewBox="0 0 14 14" width="14" height="14" aria-hidden="true">
      {status === "pass" ? (
        <path d="m3 7.4 2.6 2.6L11 4.4" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
      ) : status === "fail" ? (
        <path d="m3.6 3.6 6.8 6.8m0-6.8-6.8 6.8" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
      ) : status === "ask" ? (
        <path d="M5.2 5.4a1.9 1.9 0 1 1 2.7 1.7c-.6.3-.9.7-.9 1.3m0 2h.01" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" />
      ) : (
        <circle cx="7" cy="7" r="2.6" fill="currentColor" />
      )}
    </svg>
  );
}

function Row({ check, message }: { check: Check; message?: string }) {
  return (
    <li className={s.check} data-row>
      <Glyph status={check.status} />
      <div className={s.checkText}>
        <span className={s.checkLabel}>{check.label}</span>
        {message ? <span className={s.checkMsg}>{message}</span> : null}
      </div>
    </li>
  );
}

export function PipelineLane({ tier, state, checks, tone, count, message, size = "default" }: { tier: Tier; state: LaneState; checks: Check[]; tone: LaneTone; count?: ReactNode; message: (c: Check) => string; size?: "default" | "slide" }) {
  const [open, setOpen] = useState(false);
  const passes = checks.filter((c) => c.status === "pass");
  const rest = checks.filter((c) => c.status !== "pass");

  let body: ReactNode = null;
  if (state === "unbuilt") {
    body = <p className={s.note}>Not built yet: risky calls would go to a slower careful check.</p>;
  } else if (state === "skip") {
    body = <p className={s.note}>Not needed, an earlier tier decided.</p>;
  } else if (state === "run") {
    body = (
      <ul className={s.checks}>
        {passes.length ? (
          <li className={s.check} data-row>
            <Glyph status="pass" />
            <button type="button" className={s.fold} aria-expanded={open} onClick={() => setOpen((o) => !o)}>
              {passes.length} passed
              <span className={s.caret} aria-hidden="true">{open ? "v" : ">"}</span>
            </button>
          </li>
        ) : null}
        {open ? passes.map((c) => <Row key={c.id} check={c} />) : null}
        {rest.map((c) => (
          <Row key={c.id} check={c} message={message(c)} />
        ))}
      </ul>
    );
  }

  const cls = [s.lane, state === "skip" ? s.laneSkip : "", state === "unbuilt" ? s.laneDashed : "", s[`tone_${tone}`] ?? ""].filter(Boolean).join(" ");
  return (
    <div className={cls} data-lane={tier} data-state={state}>
      <i className={s.ring} data-ring aria-hidden="true" />
      <div className={s.laneHead}>
        <MonoTag size={size} tone={state === "unbuilt" || state === "skip" ? "neutral" : "dark"}>T{tier}</MonoTag>
        <span className={s.q}>{TIER_QUESTIONS[tier]}</span>
      </div>
      {body}
      {count ? <div className={s.count}>{count}</div> : null}
    </div>
  );
}
