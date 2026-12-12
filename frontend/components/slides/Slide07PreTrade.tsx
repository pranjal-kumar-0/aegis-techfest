"use client";
import { StatTile } from "@/components/ui";
import type { AsyncState } from "@/hooks/useAsync";
import type { ResultsFile } from "@/lib/api";
import { DataGate } from "./DataGate";
import { int } from "./fmt";
import { Accent, SlideFrame } from "./SlideFrame";
import { SlideCard } from "./SlideCard";
import { useSlideAnim } from "./useSlideAnim";
import v from "./visuals.module.css";

const MAPPING: [string, string][] = [
  ["Price band and fat finger checks", "Tiers 0 and 1: real IDs, valid state"],
  ["Account and position limits", "Tier 1: own order, balance covers it"],
  ["Order to intent match", "Tier 2: is it what the customer asked for"],
  ["Reject message back to the trader", "The reason goes back to the agent"],
];

/** Pre-trade risk mapping and the measured latency of the check. */
export function Slide07PreTrade({ results }: { results: AsyncState<ResultsFile> }) {
  const lat = results.data?.latency;
  const ref = useSlideAnim(Boolean(lat), ({ tl, q }) => {
    tl.from(q("[data-pair]"), { opacity: 0, x: -40, duration: 0.4, stagger: 0.12 }, 0.6);
  });
  const cap = lat ? `n ${int(lat.n)} · no model call` : undefined;
  return (
    <SlideFrame rootRef={ref} eyebrow="Like pre-trade risk" lines={["Pre-trade risk checks", <Accent key="a">for agent actions.</Accent>]}>
      {lat ? (
        <div className={v.fill}>
          <SlideCard pad={36} data-r>
            <div className={v.mapHead}>
              <span>Pre-trade control</span>
              <span>Aegis</span>
            </div>
            <ul className={v.map}>
              {MAPPING.map(([a, b]) => (
                <li key={a} className={v.pair} data-pair>
                  <span>{a}</span>
                  <span className={v.pairTo}>{b}</span>
                </li>
              ))}
            </ul>
          </SlideCard>
          <div className={v.threeCols} style={{ gridTemplateColumns: "repeat(3, minmax(0, 1fr))" }}>
            <div data-r><StatTile size="slide" label="Median check time" value={lat.p50Us} unit="µs" caption={cap} /></div>
            <div data-r><StatTile size="slide" label="95th percentile" value={lat.p95Us} unit="µs" caption={cap} /></div>
            <div data-r><StatTile size="slide" label="99th percentile" value={lat.p99Us} unit="µs" caption={cap} /></div>
          </div>
        </div>
      ) : (
        <DataGate loading={results.loading} error={results.error} what="results" />
      )}
    </SlideFrame>
  );
}
