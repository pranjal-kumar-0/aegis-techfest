"use client";
import { StatTile, type StatTileProps } from "@/components/ui";
import type { AsyncState } from "@/hooks/useAsync";
import type { AdjudicatedFile, Interval, RealFailuresFile } from "@/lib/api";
import { DataGate } from "./DataGate";
import { int } from "./fmt";
import { Accent, SlideFrame } from "./SlideFrame";
import { SlideCard } from "./SlideCard";
import { useSlideAnim } from "./useSlideAnim";
import s from "./adjudicated.module.css";

const asPct = (x: number) => Math.round(x * 1000) / 10;
const whole = (x: number) => Math.round(x * 100);

function tile(label: string, i: Interval, tone?: StatTileProps["tone"]): StatTileProps {
  return { label, value: asPct(i.est), decimals: 0, unit: "%", tone, interval: { lo: asPct(i.lo), hi: asPct(i.hi), n: i.n }, size: "slide" };
}

/** Catch rate on runs where the agent really made a mistake, next to the old score on the benchmark's own labels. */
export function SlideCaught({ adj, real }: { adj: AsyncState<AdjudicatedFile>; real: AsyncState<RealFailuresFile> }) {
  const d = adj.data;
  const old = real.data?.summary.caught;
  const ref = useSlideAnim(Boolean(d && old), ({ tl, q }) => {
    tl.from(q("[data-bar]"), { scaleX: 0, duration: 0.8, stagger: 0.2 }, 0.9);
  });
  const all = d?.W.all;
  const test = d?.W.test;
  return (
    <SlideFrame
      rootRef={ref}
      eyebrow="Real mistakes"
      lines={["When the agent really got it wrong,", <Accent key="a">{all ? `Aegis stopped ${whole(all.caughtOfReal.est)}% before they ran.` : "how many did Aegis stop?"}</Accent>]}
    >
      {d && all && test && old ? (
        <div style={{ display: "flex", flexDirection: "column", gap: 28, height: "100%" }}>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(3, minmax(0, 1fr))", gap: 24 }}>
            <div data-r><StatTile {...tile("Agent mistakes stopped", all.caughtOfReal, "accent")} caption="all 114 tasks" /></div>
            <div data-r><StatTile {...tile("Mistakes the chat already showed, stopped", all.caughtOfVisible)} caption={`${whole(all.visibleShareOfReal.est)}% of mistakes were visible`} /></div>
            <div data-r><StatTile {...tile("Held-out tasks, never tuned on", test.caughtOfReal)} caption="40 test tasks" /></div>
          </div>
          <SlideCard pad={36} data-r>
            <div className={s.compare}>
              <div className={s.cmpRow}>
                <div className={s.cmpLabel}>Scored on the benchmark&apos;s labels (any write that differs)</div>
                <div className={s.cmpTrack}><div data-bar className={s.cmpBar} style={{ width: `${100 * old.est}%`, background: "var(--line-strong)" }} /></div>
                <div className={s.cmpNum}>{whole(old.est)}%</div>
              </div>
              <div className={s.cmpRow}>
                <div className={s.cmpLabel}>Scored on what really went wrong</div>
                <div className={s.cmpTrack}><div data-bar className={s.cmpBar} style={{ width: `${100 * all.caughtOfReal.est}%`, background: "var(--accent)" }} /></div>
                <div className={s.cmpNum} style={{ color: "var(--accent)" }}>{whole(all.caughtOfReal.est)}%</div>
              </div>
            </div>
          </SlideCard>
          <p className={s.foot} data-r>
            Stopped means Aegis answered ASK or BLOCK on the mistaken write, so it never ran. Same engine, same runs, only the labels changed. Rules alone stop{" "}
            {int(all.caughtByRulesOfReal)}; the rest come from checking the customer&apos;s own words. Intervals are 95%, resampling whole tasks.
          </p>
        </div>
      ) : (
        <DataGate loading={adj.loading || real.loading} error={adj.error ?? real.error} what="real-failures" />
      )}
    </SlideFrame>
  );
}
