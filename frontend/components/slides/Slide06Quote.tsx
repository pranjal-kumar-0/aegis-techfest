"use client";
import { useRef } from "react";
import { MonoTag, DECISION_SUB, DECISION_TONE } from "@/components/ui";
import { DataGate } from "./DataGate";
import { modelShort } from "./fmt";
import { Label, Quote } from "./Quote";
import { quoteOfCheck } from "./slideQuote";
import { Accent, SlideFrame } from "./SlideFrame";
import { SlideCard } from "./SlideCard";
import { useSlideAnim } from "./useSlideAnim";
import { useSlideCase } from "./useSlideCase";
import type { AsyncState } from "@/hooks/useAsync";
import type { ResultsFile } from "@/lib/api";
import v from "./visuals.module.css";

type Prices = { picked: string; best: string };

/** Reads the two prices out of the selector check message, for example "costs $492.65; ... costs $473.43". */
function pricesOf(message: string): Prices | null {
  const m = message.match(/costs \$([\d.,]+);.*?costs \$([\d.,]+)/);
  return m?.[1] && m[2] ? { picked: m[1], best: m[2] } : null;
}

function Arrow() {
  return (
    <svg className={v.arrow} viewBox="0 0 120 40" aria-hidden="true">
      <path data-arrow d="M6 20H104" fill="none" stroke="var(--ink)" strokeWidth="4" strokeLinecap="round" />
      <path data-arrow d="M92 8l14 12-14 12" fill="none" stroke="var(--ink)" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

/** Case F: quote, slot, database lookup, ASK. The model only quotes; code compares. */
export function Slide06Quote({ results }: { results: AsyncState<ResultsFile> }) {
  const k = useSlideCase("F");
  const ready = !k.loading && !k.error;
  const ref = useSlideAnim(ready, ({ tl, q }) => {
    const steps = q("[data-step]");
    const arrows = q("[data-arrowbox]");
    tl.from(steps[0] ?? [], { opacity: 0, y: 24, duration: 0.45 }, 0.6);
    arrows.forEach((box, i) => {
      const paths = Array.from(box.querySelectorAll("[data-arrow]"));
      tl.from(paths, { drawSVG: 0, duration: 0.4, ease: "power1.inOut" }, ">+0.05");
      tl.from(steps[i + 1] ?? [], { opacity: 0, y: 24, duration: 0.45 }, ">-0.1");
    });
  });
  const host = useRef<HTMLDivElement>(null);
  const check = k.verdict?.checks.find((c) => c.id === "t2.items.selector");
  const quote = k.verdict ? quoteOfCheck(k.verdict, k.messages, k.c.msg, "t2.items.selector") : null;
  const word = quote?.match(/cheapest|most expensive/i)?.[0] ?? null;
  const prices = check ? pricesOf(check.message) : null;
  const model = results.data?.sampled?.extractorModel;

  return (
    <SlideFrame rootRef={ref} eyebrow="The key idea" lines={["The model only quotes.", <Accent key="a">Code compares.</Accent>]}>
      {ready && k.verdict && check && quote ? (
        <div className={v.fill}>
          <div ref={host} className={`${v.stepStrip} ${v.grow}`}>
            <SlideCard className={v.cell} data-step>
              <Label>1 · Customer said</Label>
              <Quote text={quote} mark={word ?? undefined} />
            </SlideCard>
            <span data-arrowbox className={v.arrowBox}><Arrow /></span>
            <SlideCard className={v.cell} data-step>
              <Label>2 · The slot</Label>
              <MonoTag size="slide" tone="accent" className={v.tagBig}>selector: {word?.toLowerCase() ?? "named"}</MonoTag>
              <p className={v.plain}>Only words from the customer's own sentence are kept.</p>
            </SlideCard>
            <span data-arrowbox className={v.arrowBox}><Arrow /></span>
            <SlideCard className={v.cell} data-step>
              <Label>3 · Database lookup</Label>
              {prices ? (
                <p className={v.price}>
                  <span>${prices.picked} picked</span>
                  <span>${prices.best} available</span>
                </p>
              ) : (
                <p className={v.plain}>{check.message}</p>
              )}
              <MonoTag size="slide" tone={DECISION_TONE[k.verdict.decision]} dot className={v.tagBig}>
                {k.verdict.decision}
              </MonoTag>
              <p className={v.plainSmall}>{DECISION_SUB[k.verdict.decision]}</p>
            </SlideCard>
          </div>
          <p className={v.sentence} data-r>
            The demo reads words with a fixed vocabulary.
            {model ? ` The ${modelShort(model)} variant may only return quotes that appear in the customer's words; code drops anything else.` : ""}
          </p>
        </div>
      ) : (
        <DataGate loading={k.loading} error={k.error} what="conversation" />
      )}
    </SlideFrame>
  );
}
