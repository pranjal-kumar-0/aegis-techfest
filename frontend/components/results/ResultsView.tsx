"use client";
/**
 * The /results screen. Loads /api/results once, lets the reader pick the split (default test)
 * and renders three tiles, the recall chart and the cost-vs-catch dumbbell. The tier funnel,
 * findings, rules and provenance sit behind one details toggle. A 404 shows the NO RESULTS YET card and
 * a network error shows the unreachable card; no placeholder numbers are ever drawn.
 */
import { useMemo, useRef, useState, type ReactNode } from "react";
import { isNotFound, type SplitName } from "@/lib/api";
import { useResults } from "@/hooks/useResults";
import { gsap, useGSAP, withMotion } from "@/lib/gsap";
import { pct } from "@/lib/inView";
import { Card, Eyebrow, Segmented, StatTile } from "@/components/ui";
import { RecallChart } from "@/components/ui/RecallChart";
import { Dumbbell } from "./Dumbbell";
import { buildDumbbell } from "./dumbbellRows";
import { TierFunnel } from "./TierFunnel";
import { Findings } from "./Findings";
import { RuleTable } from "./RuleTable";
import s from "./results.module.css";

const SPLITS = [
  { value: "test", label: "Test" },
  { value: "all", label: "All" },
  { value: "train", label: "Train" },
] as const;
const SPLIT_NAME: Record<SplitName, string> = { test: "test", all: "all", train: "train" };
const num = (n: number) => n.toLocaleString("en-US");
const stamp = (iso: string) => iso.replace("T", " ").slice(0, 16) + " UTC";

function Foot({ children }: { children: ReactNode }) {
  return <p className={s.foot}>{children}</p>;
}

function Hero({ split, onSplit }: { split: SplitName; onSplit?: (v: SplitName) => void }) {
  return (
    <div className={s.hero} data-load>
      <div className={s.heroText}>
        <h1 className="display">
          <span data-line>What it catches.</span>
          <br />
          <span data-line className="accent">
            What it costs.
          </span>
        </h1>
        <p className={s.lede}>Different from the benchmark is not the same as wrong. For failing runs, see <a href="/benchmarks">Benchmarks</a>.</p>
      </div>
      {onSplit ? (
        <div className={s.splitBox}>
          <span className={s.splitCap}>Which conversations</span>
          <Segmented ariaLabel="Data split" options={SPLITS} value={split} onChange={onSplit} />
        </div>
      ) : null}
    </div>
  );
}

function StateCard({ eyebrow, children }: { eyebrow: string; children: ReactNode }) {
  return (
    <Card dashed className={s.state}>
      <Eyebrow>{eyebrow}</Eyebrow>
      <p>{children}</p>
    </Card>
  );
}

export function ResultsView() {
  const { data, error, loading } = useResults();
  const [split, setSplit] = useState<SplitName>("test");
  const root = useRef<HTMLDivElement>(null);
  const ready = Boolean(data);

  useGSAP(
    () => {
      const el = root.current;
      if (!el) return;
      withMotion((k) => {
        if (!k) return;
        const lines = el.querySelectorAll("[data-line]");
        gsap.from(lines, { y: 24, opacity: 0, duration: 0.7 * k, stagger: 0.1, ease: "power2.out" });
        gsap.from(el.querySelectorAll("[data-load]:not([data-line])"), { y: 16, opacity: 0, duration: 0.5 * k, stagger: 0.06, ease: "power2.out", clearProps: "all" });
      });
    },
    { scope: root, dependencies: [ready] },
  );

  const real = data?.real[split];
  const dumb = useMemo(() => (data && real ? buildDumbbell(real, data.sampled, SPLIT_NAME[split]) : null), [data, real, split]);

  if (!data || !real || !dumb) {
    return (
      <div ref={root} className={`container ${s.page}`}>
        <Hero split={split} />
        {loading ? (
          <StateCard eyebrow="Loading">Reading the results file.</StateCard>
        ) : isNotFound(error) ? (
          <StateCard eyebrow="No results yet">
            Run <code>npm run eval</code> in the repo root, then reload.
          </StateCard>
        ) : (
          <StateCard eyebrow="API is not reachable">
            The API is not reachable.
          </StateCard>
        )}
      </div>
    );
  }

  const { meta, findings, sampled } = data;
  const swap = data.synthetic.find((r) => r.mutation === "same_user_swap");
  const gm = real.goldMatching;
  const ng = real.nonGold;

  return (
    <div ref={root} className={`container ${s.page}`}>
      <Hero split={split} onSplit={setSplit} />

      <div className={s.tiles}>
        {swap ? (
          <div data-load>
            <StatTile
              label="Same-customer swaps caught"
              value={swap.recall.aegis_full.est * 100}
              decimals={1}
              unit="%"
              tone="accent"
              delta={`tool alone ${pct(swap.recall.tool_checks.est)}`}
              interval={{ lo: swap.recall.aegis_full.lo * 100, hi: swap.recall.aegis_full.hi * 100, n: swap.recall.aegis_full.n }}
            />
          </div>
        ) : null}
        <div data-load>
          <StatTile
            label="Calls that differ from the benchmark, paused"
            value={ng.any.est * 100}
            decimals={1}
            unit="%"
            tone="accent"
            interval={{ lo: ng.any.lo * 100, hi: ng.any.hi * 100, n: ng.any.n }}
          />
        </div>
        <div data-load>
          <StatTile
            label="Calls that match the benchmark, paused"
            value={gm.any.est * 100}
            decimals={1}
            unit="%"
            tone="ask"
            interval={{ lo: gm.any.lo * 100, hi: gm.any.hi * 100, n: gm.any.n }}
          />
        </div>
      </div>

      <div data-load>
        <Card title="Cost vs catch">
          <p className={s.sub}>A good guard pauses few matching calls (grey) and many differing ones (blue).</p>
          <Dumbbell rows={dumb.rows} notReported={dumb.notReported.map((n) => n.text)} />
        </Card>
      </div>

      <div data-load>
        <Card title="Synthetic edits: who catches what">
          <p className={s.sub}>We broke the benchmark&apos;s own calls in six ways ourselves. These are synthetic edits, not real agent mistakes, so they show that the checks work, not how often agents err. A longer bar means more were caught.</p>
          <RecallChart rows={data.synthetic} />
        </Card>
      </div>

      <div data-load>
        <Card>
          <details className={s.disc}>
            <summary>Method and full tables</summary>
            <div className={s.discBody}>
              <p className={s.sub}>Each call stops at the first tier that can decide it. Counts are for the {SPLIT_NAME[split]} split.</p>
              <TierFunnel decidedAt={real.decidedAt} errored={meta.writesErrored} reproduced={findings.toolRejectionsReproduced} />
              <Findings findings={findings} />
              <RuleTable rules={real.rules} />
              <dl className={s.prov}>
                <dt>command</dt>
                <dd>{meta.command}</dd>
                <dt>generated</dt>
                <dd>{stamp(meta.generatedAt)}</dd>
                <dt>benchmark commit</dt>
                <dd>{meta.tau2Commit.slice(0, 8)}</dd>
                <dt>profile</dt>
                <dd>{meta.profile}</dd>
                <dt>seed</dt>
                <dd>{meta.seed}</dd>
                <dt>resamples</dt>
                <dd>{num(meta.bootstrapResamples)}</dd>
                <dt>conversations</dt>
                <dd>{num(meta.sims)} with a write call</dd>
                <dt>write calls</dt>
                <dd>
                  {num(meta.writesTotal)} total, {num(meta.writesAccepted)} accepted, {num(meta.writesErrored)} rejected
                </dd>
                {sampled ? (
                  <>
                    <dt>sample</dt>
                    <dd>
                      {num(sampled.nGoldMatching)} matching, {num(sampled.nNonGold)} differing; reader {sampled.extractorModel}, judge {sampled.judgeModel}
                    </dd>
                  </>
                ) : null}
              </dl>
            </div>
          </details>
        </Card>
      </div>

      <Foot>95% intervals resample whole tasks. Offline replay with simulated customers, no claim about task success.</Foot>
    </div>
  );
}
