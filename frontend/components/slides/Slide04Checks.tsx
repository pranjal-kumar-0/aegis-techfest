"use client";
import { MonoTag } from "@/components/ui";
import { CompareCard } from "@/components/ui/CompareCard";
import type { Check } from "@/lib/api";
import { DataGate } from "./DataGate";
import { Accent, SlideFrame } from "./SlideFrame";
import { SlideCard } from "./SlideCard";
import { Label } from "./Quote";
import { useSlideAnim } from "./useSlideAnim";
import { useSlideCase } from "./useSlideCase";
import v from "./visuals.module.css";

const ROW_IDS = ["t0.exists.order", "t1.owner", "t1.prov.ids", "t1.confirmed", "t1.status.items", "t2.order.place"];
const STEP = 0.12;

function Icon({ kind }: { kind: "pass" | "ask" }) {
  return kind === "pass" ? (
    <svg viewBox="0 0 28 28" width="36" height="36" aria-hidden="true">
      <circle cx="14" cy="14" r="13" fill="var(--allow-soft)" />
      <path d="m8 14.5 4 4 8-9" fill="none" stroke="var(--allow)" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  ) : (
    <svg viewBox="0 0 28 28" width="36" height="36" aria-hidden="true">
      <circle cx="14" cy="14" r="13" fill="var(--ask-soft)" />
      <path d="M10.6 11a3.5 3.5 0 1 1 5 3.1c-1.1.6-1.6 1.2-1.6 2.4m0 3.4h.01" fill="none" stroke="var(--ask)" strokeWidth="2.6" strokeLinecap="round" />
    </svg>
  );
}

function Row({ check, last }: { check: Check; last: boolean }) {
  return (
    <li className={`${v.check} ${last ? v.checkAsk : ""}`} data-tick data-flip-row={last ? "" : undefined}>
      <span className={v.icon}>
        {last ? <span className={v.iconAsk} data-ask-icon><Icon kind="ask" /></span> : null}
        <span className={last ? v.iconPass : undefined} data-pass-icon={last ? "" : undefined}><Icon kind="pass" /></span>
      </span>
      <span className={v.checkLabel}>{check.label}</span>
      <MonoTag tone={last ? "ask" : "neutral"} size="slide">T{check.tier}</MonoTag>
    </li>
  );
}

/** Case E: the passing checks tick in one by one, then the intent check flips to ASK. */
export function Slide04Checks() {
  const k = useSlideCase("E");
  const ready = !k.loading && !k.error;
  const ref = useSlideAnim(ready, ({ tl, q }) => {
    const ticks = q("[data-tick]");
    const pass = q("[data-pass-icon]");
    const ask = q("[data-ask-icon]");
    const flip = q("[data-flip-row]");
    tl.from(ticks, { opacity: 0, x: -28, duration: 0.35, stagger: STEP }, 0.7);
    if (pass.length) {
      tl.to(pass, { opacity: 0, scale: 0.5, duration: 0.25 }, ">+0.15");
      tl.from(ask, { opacity: 0, scale: 0.4, duration: 0.3, ease: "back.out(2)" }, "<");
      tl.from(flip, { backgroundColor: "#ffffff", duration: 0.3 }, "<");
    }
  });
  const rows = k.verdict ? ROW_IDS.map((id) => k.verdict?.checks.find((c) => c.id === id)).filter((c): c is Check => Boolean(c)) : [];
  const delay = 0.7 + rows.length * STEP + 0.9;

  return (
    <SlideFrame rootRef={ref} eyebrow="Why checks miss it" lines={["Every ID was real.", <Accent key="a">The order was not the one meant.</Accent>]}>
      {ready && k.verdict ? (
        <div className={v.twoCols}>
          <SlideCard data-r>
            <Label>What the usual checks see</Label>
            <ul className={v.checks}>
              {rows.map((c, i) => (
                <Row key={c.id} check={c} last={i === rows.length - 1 && c.status === "ask"} />
              ))}
            </ul>
          </SlideCard>
          <div className={v.compareHost} data-r>
            <CompareCard verdict={k.verdict} messages={k.messages} callMsg={k.c.msg} curated={{ said: k.c.said, has: k.c.has }} playKey={1} delay={delay} size="slide" />
          </div>
        </div>
      ) : (
        <DataGate loading={k.loading} error={k.error} what="conversation" />
      )}
    </SlideFrame>
  );
}
