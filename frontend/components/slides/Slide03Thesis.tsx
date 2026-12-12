"use client";
import type { AsyncState } from "@/hooks/useAsync";
import type { RealFailuresFile } from "@/lib/api";
import { DataGate } from "./DataGate";
import { int } from "./fmt";
import { Accent, SlideFrame } from "./SlideFrame";
import { SlideCard } from "./SlideCard";
import { useSlideAnim } from "./useSlideAnim";
import v from "./visuals.module.css";

/** The claim in three sentences. The run count comes from the real failure results file. */
export function Slide03Thesis({ real }: { real: AsyncState<RealFailuresFile> }) {
  const runs = real.data?.meta.runs;
  const ref = useSlideAnim(runs !== undefined);
  return (
    <SlideFrame rootRef={ref} eyebrow="The idea" lines={["Valid under policy.", <Accent key="a">Not what they asked.</Accent>]}>
      {runs !== undefined ? (
        <SlideCard pad={48} data-r>
          <div className={v.thesis}>
            <p>Turning written policy into tool-call rules is close to solved.</p>
            <p>The remaining risk is a write that is valid under policy but is not what the customer asked for.</p>
            <p>
              Aegis checks every write against the customer&apos;s own quoted words, and on {int(runs)} real tau2 runs we measure how much of that it
              catches and what it costs in false asks.
            </p>
          </div>
        </SlideCard>
      ) : (
        <DataGate loading={real.loading} error={real.error} what="real-failures" />
      )}
    </SlideFrame>
  );
}
