"use client";
import type { ReactNode } from "react";
import { Pipeline } from "@/components/ui/Pipeline";
import type { AsyncState } from "@/hooks/useAsync";
import type { RealSplit, ResultsFile, Tier } from "@/lib/api";
import { DataGate } from "./DataGate";
import { int } from "./fmt";
import { Accent, SlideFrame } from "./SlideFrame";
import { SlideCard } from "./SlideCard";
import { useSlideAnim } from "./useSlideAnim";
import v from "./visuals.module.css";

/** "83 blocked", "2,105 allowed · 448 asked · 4 blocked", or a plain note when a tier decided nothing. */
function tierCount(real: RealSplit, tier: Tier): ReactNode {
  if (tier === 3) return undefined;
  const d = real.decidedAt[String(tier) as "0" | "1" | "2" | "3"];
  const parts = [
    d.allow ? `${int(d.allow)} allowed` : "",
    d.ask ? `${int(d.ask)} asked` : "",
    d.block ? `${int(d.block)} blocked` : "",
  ].filter(Boolean);
  return parts.length ? parts.join(" · ") : "decided none";
}

/** The four tiers in explainer mode with the number of real calls each one decided. */
export function Slide05Tiers({ results }: { results: AsyncState<ResultsFile> }) {
  const ref = useSlideAnim(Boolean(results.data));
  const real = results.data?.real.all;
  const counts: Partial<Record<Tier, ReactNode>> = real ? { 0: tierCount(real, 0), 1: tierCount(real, 1), 2: tierCount(real, 2) } : {};
  return (
    <SlideFrame rootRef={ref} eyebrow="How it works" lines={["Four questions,", <Accent key="a">cheapest first.</Accent>]}>
      {real ? (
        <div className={v.fill}>
          <SlideCard data-r>
            <Pipeline size="slide" verdict={null} counts={counts} tool="The call" />
          </SlideCard>
          <p className={v.sentence} data-r>
            A call moves on only if it passes. The first tier that objects decides. Counts are {int(real.nAccepted)} accepted real writes.
          </p>
        </div>
      ) : (
        <DataGate loading={results.loading} error={results.error} what="results" />
      )}
    </SlideFrame>
  );
}
