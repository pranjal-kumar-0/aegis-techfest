"use client";
import type { AsyncState } from "@/hooks/useAsync";
import type { AdjudicatedFile } from "@/lib/api";
import { DataGate } from "./DataGate";
import { Accent, SlideFrame } from "./SlideFrame";
import { SlideCard } from "./SlideCard";
import { Label } from "./Quote";
import { useSlideAnim } from "./useSlideAnim";
import s from "./adjudicated.module.css";

/** Reviewer pattern slugs grouped into plain names. Slugs not listed fall under "Other". */
const GROUPS: Record<string, string> = {
  wrong_order: "Acted on the wrong order",
  wrong_order_id: "Acted on the wrong order",
  wrong_payment: "Wrong card or refund method",
  wrong_variant: "Right product, wrong version",
  wrong_item: "Wrong item",
  wrong_tool: "Cancelled when they wanted a change",
  no_confirmation: "Went ahead without a yes",
  extra_write: "Did something extra",
  extra_items: "Did something extra",
  partial_items: "Too few items",
  wrong_scope: "Too few items",
};

const NEXT = [
  { t: "Compare the agent's read-back with the call", b: "Wrong orders, wrong versions and wrong cards are the biggest gaps. Checking each field the agent read back against what it then called aims straight at them." },
  { t: "Send only the hard cases to a bigger model", b: "Tier 3 is designed, not built. Only calls the cheap tiers are unsure about would go to it, so the fast path stays fast." },
  { t: "Tune per deployment", b: "A bank wants more asks, a shop fewer. Every rule has a measured precision, so which rules ask and which only warn can be set per customer." },
  { t: "A second domain", b: "Retail is the only one shipped. Rules are typed per domain; airline is next." },
];

/** What Aegis still misses on real mistakes, grouped, and what we would build next. */
export function SlideNext({ adj }: { adj: AsyncState<AdjudicatedFile> }) {
  const pats = adj.data?.W.all.realErrorPatterns;
  const ref = useSlideAnim(Boolean(pats));
  const rows = new Map<string, { n: number; missed: number }>();
  for (const [k, v] of Object.entries(pats ?? {})) {
    const g = GROUPS[k] ?? "Other";
    const r = rows.get(g) ?? { n: 0, missed: 0 };
    r.n += v.n;
    r.missed += v.n - v.caught;
    rows.set(g, r);
  }
  const top = [...rows.entries()].filter(([g]) => g !== "Other").sort((a, b) => b[1].missed - a[1].missed).slice(0, 6);
  return (
    <SlideFrame rootRef={ref} eyebrow="Honest limits" lines={["What it still misses.", <Accent key="a">What we build next.</Accent>]}>
      {pats ? (
        <div style={{ display: "grid", gridTemplateColumns: "minmax(0, 1fr) minmax(0, 1fr)", gap: 24, height: "100%" }}>
          <SlideCard data-r>
            <Label>Real mistakes it let through, by kind</Label>
            {top.map(([g, r]) => (
              <div key={g} className={s.missRow} data-r>
                <span>{g}</span>
                <span className={s.missNum}>{r.missed} of {r.n}</span>
              </div>
            ))}
          </SlideCard>
          <SlideCard data-r>
            <Label>Next</Label>
            {NEXT.map((x, i) => (
              <div key={x.t} className={s.nextItem} data-r>
                <span className={s.nextNum}>0{i + 1}</span>
                <div>
                  <div className={s.nextTitle}>{x.t}</div>
                  <div className={s.nextBody}>{x.b}</div>
                </div>
              </div>
            ))}
          </SlideCard>
        </div>
      ) : (
        <DataGate loading={adj.loading} error={adj.error} what="real-failures" />
      )}
    </SlideFrame>
  );
}
