"use client";
import type { AsyncState } from "@/hooks/useAsync";
import type { Interval, ReaderCompareFile } from "@/lib/api";
import { DataGate } from "./DataGate";
import { Accent, SlideFrame } from "./SlideFrame";
import { SlideCard } from "./SlideCard";
import { useSlideAnim } from "./useSlideAnim";
import s from "./adjudicated.module.css";

const pct = (x: number) => `${Math.round(x * 100)}%`;
const range = (i: Interval) => `${Math.round(i.lo * 100)} to ${Math.round(i.hi * 100)}`;

const ROWS = [
  { key: "lexical", name: "Word patterns", note: "what runs today, no model", color: "var(--accent)" },
  { key: "llm", name: "Claude Haiku reads the chat", note: "quotes only, code decides", color: "var(--ink)" },
  { key: "either", name: "Either one objects", note: "both readers together", color: "#8790a2" },
] as const;

/** The same engine with three ways of reading the customer's words, scored on the hand-checked labels. */
export function SlideReader({ cmp }: { cmp: AsyncState<ReaderCompareFile> }) {
  const d = cmp.data;
  const ref = useSlideAnim(Boolean(d), ({ tl, q }) => {
    tl.from(q("[data-bar]"), { scaleX: 0, duration: 0.7, stagger: 0.08 }, 0.6);
  });
  const col = (title: string, pick: (k: (typeof ROWS)[number]["key"]) => Interval, good: string) => (
    <SlideCard data-r>
      <div className={s.exampleTag}>{title}</div>
      <p className={s.foot} style={{ marginBottom: 18 }}>{good}</p>
      <div className={s.compare}>
        {ROWS.map((r) => {
          const v = pick(r.key);
          return (
            <div key={r.key}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", marginBottom: 8 }}>
                <span className={s.cmpLabel}>{r.name}</span>
                <span className={s.cmpNum} style={{ fontSize: 34, color: r.color }}>{pct(v.est)}</span>
              </div>
              <div className={s.cmpTrack} style={{ height: 22 }}>
                <div data-bar className={s.cmpBar} style={{ width: `${100 * v.est}%`, background: r.color }} />
              </div>
              <div className={s.exampleSrc}>95% range {range(v)}</div>
            </div>
          );
        })}
      </div>
    </SlideCard>
  );
  return (
    <SlideFrame rootRef={ref} eyebrow="Why not just use a model?" lines={["We tried a model as the reader.", <Accent key="a">It reads more, and asks more.</Accent>]}>
      {d ? (
        <div style={{ display: "flex", flexDirection: "column", gap: 24, height: "100%" }}>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(3, minmax(0, 1fr))", gap: 24 }}>
            {col("Real mistakes stopped", (k) => d[k].realMistakesStopped, "Higher is better. All 114 tasks.")}
            {col("Held-out tasks", (k) => d[k].realMistakesStoppedTest, "Higher is better. 40 tasks never tuned on.")}
            {col("Good runs with a flag", (k) => d[k].passingRunsFlagged, "Lower is better. 1,324 passing runs.")}
          </div>
          <p className={s.foot} data-r>
            Same engine, same labels; only the reader of the customer&apos;s words changes. The model never decides: it copies quotes into a form, code drops any quote not in the chat, code compares. Word patterns stay the default: free, a few milliseconds, no network. Both readers together are the upgrade path for teams that accept more confirmation questions.
          </p>
        </div>
      ) : (
        <DataGate loading={cmp.loading} error={cmp.error} what="real-failures" />
      )}
    </SlideFrame>
  );
}
