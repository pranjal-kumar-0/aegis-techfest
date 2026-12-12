"use client";
import { useRef } from "react";
import { ToolCall } from "@/components/tool/ToolCall";
import { MonoTag } from "@/components/ui";
import { idLabelsFromBook, sessionUserOf } from "@/lib/idLabels";
import { recordBook } from "@/lib/records";
import { DataGate } from "./DataGate";
import { Label, Quote } from "./Quote";
import { quoteOfCheck } from "./slideQuote";
import { Accent, SlideFrame } from "./SlideFrame";
import { SlideCard } from "./SlideCard";
import { UnderlineText } from "./UnderlineText";
import { useSlideAnim } from "./useSlideAnim";
import { useSlideCase } from "./useSlideCase";
import v from "./visuals.module.css";

/** Case E as three cards: what the customer said, what the call does, what the tool answered. */
export function Slide02Wrong() {
  const k = useSlideCase("E");
  const ready = !k.loading && !k.error;
  const ref = useSlideAnim(ready);
  const callHost = useRef<HTMLDivElement>(null);
  const quote = k.verdict ? quoteOfCheck(k.verdict, k.messages, k.c.msg, "t2.order.place") : null;
  const place = k.verdict?.checks.find((c) => c.id === "t2.order.place");
  const shipsTo = place?.message.match(/ships to (.+?)\.?$/)?.[1] ?? null;
  const labels = k.sim ? idLabelsFromBook(recordBook(k.sim.messages, k.c.msg), sessionUserOf(k.sim.messages.slice(0, k.c.msg))) : undefined;
  const orderId = typeof k.args.order_id === "string" ? k.args.order_id : null;

  return (
    <SlideFrame rootRef={ref} eyebrow="Problem" lines={["The call looks fine.", <Accent key="a">It is still wrong.</Accent>]}>
      {ready && k.sim && k.step ? (
        <div className={v.fill}>
          <div className={`${v.threeCols} ${v.grow}`}>
            <SlideCard data-r className={v.cell}>
              <Label>Customer said</Label>
              {quote ? <Quote text={quote} /> : <p className={v.plain}>The recorded call has no matching customer quote.</p>}
            </SlideCard>
            <div ref={callHost} className={v.callHost} data-r>
              <ToolCall variant="slide" name={k.step.tool} args={k.args} labels={labels} />
              {shipsTo ? <UnderlineText host={callHost} text={shipsTo} delay={1.5} /> : null}
            </div>
            <SlideCard data-r className={v.cell}>
              <Label>The shop's tool said</Label>
              <MonoTag size="slide" tone={k.step.accepted ? "allow" : "block"} dot className={v.tagBig}>
                {k.step.accepted ? "SUCCESS" : "REJECTED"}
              </MonoTag>
              <p className={v.plain}>{k.step.accepted ? `It accepted the call and changed order ${orderId ?? ""}.` : "It refused the call."}</p>
            </SlideCard>
          </div>
          <p className={v.mono} data-r>
            real conversation {k.sim.model}, task {k.sim.taskId}; the tool {k.step.accepted ? "accepted" : "rejected"} it
          </p>
        </div>
      ) : (
        <DataGate loading={k.loading} error={k.error} what="conversation" />
      )}
    </SlideFrame>
  );
}

