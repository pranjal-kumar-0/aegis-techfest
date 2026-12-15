"use client";
import type { AsyncState } from "@/hooks/useAsync";
import type { AdjudicatedFile, ResultsFile } from "@/lib/api";
import { int } from "./fmt";
import { Accent, SlideFrame } from "./SlideFrame";
import { SlideCard } from "./SlideCard";
import { useSlideAnim } from "./useSlideAnim";
import s from "./adjudicated.module.css";

/** Closing summary: what exists, how it was measured, and what it means. Numbers come from the result files. */
export function SlideClose({ adj, results }: { adj: AsyncState<AdjudicatedFile>; results: AsyncState<ResultsFile> }) {
  const ref = useSlideAnim(true);
  const w = adj.data?.W.all;
  const lat = results.data?.latency;
  const pct = (x: number) => `${Math.round(x * 100)}%`;
  return (
    <SlideFrame rootRef={ref} eyebrow="Aegis" lines={["Check the call.", <Accent key="a">Before it runs.</Accent>]}>
      <div className={s.closeCols}>
        <SlideCard data-r>
          <h3 className={s.closeHead}>It works</h3>
          <ul className={s.closeList}>
            <li>{w ? `Stopped ${pct(w.caughtOfReal.est)} of real agent mistakes before they ran` : "Stops real agent mistakes before they run"}</li>
            <li>Catches every made-up ID and wrong order status in our tests</li>
            <li>{lat ? `${(lat.p50Us / 1000).toFixed(1)} ms median check, no model call` : "Milliseconds per check, no model call"}</li>
            <li>Tells the agent why, so it can fix the call</li>
          </ul>
        </SlideCard>
        <SlideCard data-r>
          <h3 className={s.closeHead}>It is measured</h3>
          <ul className={s.closeList}>
            <li>1,824 real conversations from four agent models</li>
            <li>{w ? `All ${int(w.runs)} failures read one by one, blind to Aegis` : "Every failure read one by one, blind to Aegis"}</li>
            <li>Rules tuned on 74 tasks, scored once on 40 held out</li>
            <li>Every number rebuilds with one command</li>
          </ul>
        </SlideCard>
        <SlideCard data-r>
          <h3 className={s.closeHead}>It is usable</h3>
          <ul className={s.closeList}>
            <li>HTTP API, TypeScript SDK, Python client</li>
            <li>Drop-in examples for OpenAI, Anthropic, LangGraph</li>
            <li>Docker compose, 170+ tests</li>
            <li>Full source on GitHub</li>
          </ul>
        </SlideCard>
      </div>
      <p className={s.foot} style={{ marginTop: 32 }} data-r>github.com/pranjal-kumar-0/aegis-techfest</p>
    </SlideFrame>
  );
}
