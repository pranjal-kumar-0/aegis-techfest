"use client";
import { StatTile, type StatTileProps } from "@/components/ui";
import type { AsyncState } from "@/hooks/useAsync";
import type { CleanFile, Interval, RealFailuresFile } from "@/lib/api";
import { DataGate } from "./DataGate";
import { int } from "./fmt";
import { Accent, SlideFrame } from "./SlideFrame";
import { SlideCard } from "./SlideCard";
import { useSlideAnim } from "./useSlideAnim";
import v from "./visuals.module.css";

const asPct = (x: number) => Math.round(x * 1000) / 10;
const whole = (x: number) => String(Math.round(x * 100));

function tile(label: string, i: Interval, tone?: StatTileProps["tone"], size: StatTileProps["size"] = "slide"): StatTileProps {
  return { label, value: asPct(i.est), decimals: 0, unit: "%", tone, interval: { lo: asPct(i.lo), hi: asPct(i.hi), n: i.n }, size };
}

/** Failing runs with a write that differs from gold: how many Aegis flags, by which tier, and the false flag cost. */
export function Slide08Real({ real, clean }: { real: AsyncState<RealFailuresFile>; clean: AsyncState<CleanFile> }) {
  const d = real.data;
  const ref = useSlideAnim(Boolean(d) && !clean.loading);
  const m = d?.summary;
  const c = clean.data?.views.excludeAllFixed;
  const lines: [string, string] = c
    ? ["On tasks not changed in the corrected file,", `Aegis flags ${whole(c.caught.est)}% of wrong writes.`]
    : m
      ? [`${int(m.failing)} of ${int(d.meta.runs)} runs fail.`, `${int(m.wrong.n)} made a wrong write.`]
      : ["Real failed runs,", "replayed."];
  return (
    <SlideFrame rootRef={ref} eyebrow="Real failures" lines={[lines[0], <Accent key="a">{lines[1]}</Accent>]}>
      {d && m ? (
        <div className={v.fill}>
          {c && (
            <div className={v.threeCols} style={{ gridTemplateColumns: "repeat(3, minmax(0, 1fr))" }}>
              <div data-r><StatTile {...tile("Wrong writes flagged, clean tasks", c.caught, "accent")} caption={`${int(c.tasks)} tasks, ${int(c.wrongRuns)} wrong-write runs`} /></div>
              <div data-r><StatTile {...tile("Wrong writes missed, clean tasks", c.missed, "block")} caption="Intervals overlap with all tasks" /></div>
              <div data-r><StatTile {...tile("Passing runs with an ASK or BLOCK, clean tasks", c.passingFlagged, "ask")} caption={`${int(c.passingFlagged.n)} passing runs`} /></div>
            </div>
          )}
          <div className={v.threeCols} style={{ gridTemplateColumns: "repeat(3, minmax(0, 1fr))" }}>
            <div data-r><StatTile {...tile(c ? "Flagged, all tasks" : "Wrong writes flagged", m.caught, "accent", c ? "default" : "slide")} caption={`${int(m.wrong.n)} wrong-write runs: ${int(m.wrong.rules)} by rules, ${int(m.wrong.intent)} by the intent check`} /></div>
            <div data-r><StatTile {...tile(c ? "Missed, all tasks" : "Wrong writes missed", m.missed, "block", c ? "default" : "slide")} caption={`${int(m.wrong.missed)} of ${int(m.wrong.n)} runs`} /></div>
            <div data-r><StatTile {...tile(c ? "Passing runs flagged, all tasks" : "Passing runs with an ASK or BLOCK", m.falseFlag.runs, "ask", c ? "default" : "slide")} caption={`${int(m.passing)} passing runs`} /></div>
          </div>
          <p className={v.mono} data-r>
            On cleaner tasks the catch rate is lower than on all tasks, but the intervals overlap. Rules add almost nothing on real failures. The intent check is where the catch comes from. False flags are the cost.
            Wrong means differs from the benchmark&apos;s expected action. Gold is not always right. Not hand labelled.{" "}
            {d.meta.primary === "lexical"
              ? `Headline uses the word-matching reader: the language model replay is only ${whole(d.meta.frameCoverage)}% cached.`
              : "Headline uses the language model reader."}{" "}
            Intervals are 95%.
          </p>
        </div>
      ) : (
        <DataGate loading={real.loading} error={real.error} what="real-failures" />
      )}
    </SlideFrame>
  );
}
