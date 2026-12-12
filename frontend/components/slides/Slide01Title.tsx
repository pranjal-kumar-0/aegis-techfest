"use client";
import { Pipeline } from "@/components/ui/Pipeline";
import { DataGate } from "./DataGate";
import { Accent, SlideFrame } from "./SlideFrame";
import { SlideCard } from "./SlideCard";
import { useSlideAnim } from "./useSlideAnim";
import { useSlideCase } from "./useSlideCase";
import s from "./slides.module.css";

/** Case B (an edited call on a real conversation) running through the Pipeline once. */
export function Slide01Title() {
  const k = useSlideCase("B");
  const ref = useSlideAnim(!k.loading && !k.error);
  return (
    <SlideFrame
      rootRef={ref}
      eyebrow="Problem 9 · TeamMeowman"
      lines={["Check the call.", <Accent key="a">Before it runs.</Accent>]}
      aside={
        <>
          <p>An AI support agent is about to change a real order. Aegis checks the call first.</p>
          {k.sim ? <p className={s.asideCap}>real conversation {k.sim.model}, task {k.sim.taskId}, one item ID edited</p> : null}
        </>
      }
    >
      {k.sim && k.step && k.verdict ? (
        <SlideCard pad={28} data-r>
          <Pipeline size="slide" verdict={k.verdict} playKey={1} tool={k.step.tool} messages={k.messages} callMsg={k.c.msg} />
        </SlideCard>
      ) : (
        <DataGate loading={k.loading} error={k.error} what="conversation" />
      )}
    </SlideFrame>
  );
}
