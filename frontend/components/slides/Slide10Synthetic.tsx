"use client";
import type { ReactNode } from "react";
import { StatTile } from "@/components/ui";
import { RecallChart } from "@/components/ui/RecallChart";
import type { AsyncState } from "@/hooks/useAsync";
import type { ResultsFile } from "@/lib/api";
import { pct } from "@/lib/inView";
import { DataGate } from "./DataGate";
import { Accent, SlideFrame } from "./SlideFrame";
import { SlideCard } from "./SlideCard";
import { useSlideAnim } from "./useSlideAnim";
import v from "./visuals.module.css";

const asPct = (x: number) => Math.round(x * 1000) / 10;

/** Recall of each guard on synthetic edits, with the same-customer swap called out. */
export function Slide10Synthetic({ results }: { results: AsyncState<ResultsFile> }) {
  const r = results.data;
  const row = r?.synthetic.find((m) => m.mutation === "same_user_swap");
  const ref = useSlideAnim(Boolean(r && row));
  const full = row?.recall.aegis_full;
  const tool = row?.recall.tool_checks;
  const lines: [string, ReactNode] = [
    "Same customer, wrong record:",
    full ? <Accent key="a">caught {pct(full.est)}.</Accent> : "not loaded.",
  ];
  return (
    <SlideFrame rootRef={ref} eyebrow="Synthetic edits, not real mistakes" lines={lines}>
      {r && row && full && tool ? (
        <div className={v.chartRow}>
          <SlideCard pad={28} data-r>
            <RecallChart rows={r.synthetic} size="slide" />
          </SlideCard>
          <div className={v.side}>
            <div data-r>
              <StatTile size="slide" label="Aegis, all checks" value={asPct(full.est)} decimals={1} unit="%" tone="accent" interval={{ lo: asPct(full.lo), hi: asPct(full.hi), n: row.n }} />
            </div>
            <div data-r>
              <StatTile size="slide" label="Tool checks alone" value={asPct(tool.est)} decimals={1} unit="%" interval={{ lo: asPct(tool.lo), hi: asPct(tool.hi), n: row.n }} />
            </div>
            <p className={v.mono} data-r>synthetic edits we made ourselves, not real model mistakes. They show the checks work, not how often agents err.</p>
          </div>
        </div>
      ) : (
        <DataGate loading={results.loading} error={results.error} what="results" />
      )}
    </SlideFrame>
  );
}
