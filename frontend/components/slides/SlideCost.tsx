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

/** One in N, rounded to a whole number, for the headline. */
const oneIn = (x: number) => (x > 0 ? Math.round(1 / x) : 0);

/**
 * What Aegis costs on runs that passed. Flagged passing runs split three ways: a policy rule
 * (the benchmark's own answer breaks the written policy), a pause a reviewer agreed with, or
 * an unneeded question. Shares come from a labelled sample scaled to every passing run.
 */
export function SlideCost({ adj }: { adj: AsyncState<AdjudicatedFile> }) {
  const p = adj.data?.P;
  const ref = useSlideAnim(Boolean(p), growParts);
  const all = p?.allPassing ?? 0;
  const b = p?.flagBreakdown.ofAllPassing;
  const n = (x: number) => Math.round(x * all);
  const policy = b ? n(b.policy.est) : 0;
  const needed = b ? n(b.needed.est) : 0;
  const unneeded = b ? n(b.unneeded.est) : 0;
  const flagged = p?.pool.flagged ?? 0;
  return (
    <SlideFrame
      rootRef={ref}
      eyebrow="The cost"
      lines={["The price is an extra question", <Accent key="a">{b ? `on about 1 in ${oneIn(b.unneeded.est)} good runs.` : "on some good runs."}</Accent>]}
    >
      {p && b ? (
        <div style={{ display: "flex", flexDirection: "column", gap: 28, height: "100%" }}>
          <SlideCard pad={40} data-r>
            <StackBar
              columns={4}
              parts={[
                { key: "none", n: all - flagged, tone: "soft", label: "No flag", text: "The call ran as normal." },
                { key: "policy", n: policy, tone: "accent", label: "Policy block", text: "The benchmark's own answer breaks the written policy." },
                { key: "needed", n: needed, tone: "ask", label: "Fair pause", text: "A reviewer agreed the agent should have checked first." },
                { key: "unneeded", n: unneeded + (flagged - policy - needed - unneeded), tone: "block", label: "Extra question", text: "The customer had already been clear." },
              ]}
            />
          </SlideCard>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(2, minmax(0, 1fr))", gap: 24 }}>
            <div className={s.example} data-r>
              <div className={s.exampleTag}><i style={{ background: "var(--accent)" }} />Policy block</div>
              <p className={s.exampleText}>
                The policy says that once an order&apos;s items are changed, the order cannot be changed again. Some expected answers change the address afterwards. Aegis blocks that. The benchmark scores it as a pass.
              </p>
            </div>
            <div className={s.example} data-r>
              <div className={s.exampleTag}><i style={{ background: "var(--ask)" }} />What an ASK costs</div>
              <p className={s.exampleText}>
                An ASK is not a refusal. The agent gets the reason, reads the details back, the customer says yes, and the call goes through. One extra turn.
              </p>
            </div>
          </div>
          <p className={s.foot} data-r>
            {int(all)} passing runs, {int(flagged)} with an ASK or BLOCK. The split comes from {int(p.sample.flaggedRuns)} flagged runs read one by one, blind, mixed with {int(p.sample.cleanRuns)} unflagged ones, then scaled. Estimates, not exact counts.
          </p>
        </div>
      ) : (
        <DataGate loading={adj.loading} error={adj.error} what="real-failures" />
      )}
    </SlideFrame>
  );
}
