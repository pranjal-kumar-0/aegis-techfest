"use client";
import type { AsyncState } from "@/hooks/useAsync";
import type { AdjudicatedFile } from "@/lib/api";
import { DataGate } from "./DataGate";
import { int } from "./fmt";
import { Accent, SlideFrame } from "./SlideFrame";
import { SlideCard } from "./SlideCard";
import { StackBar, growParts } from "./StackBar";
import { useSlideAnim } from "./useSlideAnim";
import s from "./adjudicated.module.css";

/** Three real cases, each checked by hand against its case file (W-001, W-005, W-106). */
const EXAMPLES = [
  {
    tone: "var(--block)",
    tag: "Agent mistake",
    text: "The customer asked to drop one garden hose from an order. The agent cancelled the whole order without asking.",
    src: "claude-3.7-sonnet, task 28",
  },
  {
    tone: "#8790a2",
    tag: "Simulated customer",
    text: "The script said: if there is no RGB keyboard, take one with no backlight. The simulated customer picked white backlight and said yes.",
    src: "gpt-4.1, task 0",
  },
  {
    tone: "var(--allow)",
    tag: "Answer key wrong",
    text: "The script said: refund to the other card. The agent did exactly that. The answer key expected the original card.",
    src: "o4-mini, task 98",
  },
];

/** Of the runs the benchmark calls a wrong write, how many were really the agent's mistake. */
export function SlideLabels({ adj }: { adj: AsyncState<AdjudicatedFile> }) {
  const w = adj.data?.W.all;
  const ref = useSlideAnim(Boolean(w), growParts);
  const c = w?.classes ?? {};
  const k = adj.data?.agreement.w.kappaRealVsNot;
  return (
    <SlideFrame
      rootRef={ref}
      eyebrow="Checking the benchmark"
      lines={[w ? `The benchmark flags ${int(w.runs)} runs as wrong.` : "The benchmark's own labels,", <Accent key="a">{w ? "We read every one." : "read by hand."}</Accent>]}
    >
      {w ? (
        <div style={{ display: "flex", flexDirection: "column", gap: 28, height: "100%" }}>
          <SlideCard pad={40} data-r>
            <StackBar
              columns={4}
              parts={[
                { key: "real", n: c.REAL_ERROR ?? 0, tone: "block", label: "Agent mistake", text: "Not what the customer asked for, or against the policy." },
                { key: "sim", n: c.SIM_ERROR ?? 0, tone: "grey", label: "Simulated customer", text: "The test customer broke its own script. The agent did what it was told." },
                { key: "ok", n: c.ACCEPTABLE ?? 0, tone: "allow", label: "Fine", text: "The answer key was too narrow or wrong." },
                { key: "unclear", n: c.UNCLEAR ?? 0, tone: "skip", label: "Unclear", text: "The record does not settle it." },
              ]}
            />
          </SlideCard>
          <div className={s.examples}>
            {EXAMPLES.map((e) => (
              <div key={e.tag} className={s.example} data-r>
                <div className={s.exampleTag}><i style={{ background: e.tone }} />{e.tag}</div>
                <p className={s.exampleText}>{e.text}</p>
                <p className={s.exampleSrc}>{e.src}</p>
              </div>
            ))}
          </div>
          <p className={s.foot} data-r>
            Every run was read against the customer&apos;s script, the chat and the policy, blind to what Aegis said. A second independent pass agreed
            {k != null ? ` (kappa ${k.toFixed(2)} on mistake or not)` : ""}. Reviewers were Claude models working to a written guide, not people.
          </p>
        </div>
      ) : (
        <DataGate loading={adj.loading} error={adj.error} what="real-failures" />
      )}
    </SlideFrame>
  );
}
