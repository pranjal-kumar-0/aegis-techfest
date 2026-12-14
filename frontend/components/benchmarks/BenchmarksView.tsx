"use client";
/**
 * The /benchmarks screen. Loads /api/real-failures once. One headline, a single stacked bar of
 * the failing runs, three tiles with intervals, a small figure for false flags on passing runs
 * and a short limits note. "Wrong" means "differs from the benchmark's gold action". 404 and
 * network errors show a plain card; no placeholder numbers are ever drawn.
 */
import { useRef, type ReactNode } from "react";
import { isNotFound, type Interval } from "@/lib/api";
import { useRealFailures, useRealFailuresClean } from "@/hooks/useRealFailures";
import { gsap, useGSAP, withMotion } from "@/lib/gsap";
import { Card, Eyebrow, IntervalBar, StatTile } from "@/components/ui";
import { JudgeCompare } from "./JudgeCompare";
import s from "./benchmarks.module.css";

const num = (n: number) => n.toLocaleString("en-US");
const pc = (x: number) => `${(x * 100).toFixed(1)}%`;
const span = (i: Interval) => ({ lo: i.lo * 100, hi: i.hi * 100, n: i.n });

function StateCard({ eyebrow, children }: { eyebrow: string; children: ReactNode }) {
  return (
    <Card dashed className={s.state}>
      <Eyebrow>{eyebrow}</Eyebrow>
      <p>{children}</p>
    </Card>
  );
}

export function BenchmarksView() {
  const { data, error, loading } = useRealFailures();
  const clean = useRealFailuresClean().data;
  const root = useRef<HTMLDivElement>(null);
  const ready = Boolean(data);

  useGSAP(
    () => {
      const el = root.current;
      if (!el) return;
      withMotion((k) => {
        if (!k) return;
        gsap.from(el.querySelectorAll("[data-load]"), { y: 16, opacity: 0, duration: 0.5 * k, stagger: 0.06, ease: "power2.out", clearProps: "all" });
        gsap.from(el.querySelectorAll("[data-seg]"), { scaleX: 0, duration: 0.7 * k, stagger: 0.12, ease: "power2.out", delay: 0.3 * k });
      });
    },
    { scope: root, dependencies: [ready] },
  );

  const hero = (lede: ReactNode) => (
    <div className={s.hero} data-load>
      <h1 className="display">What Aegis does on real failures.</h1>
      <p className={s.lede}>{lede}</p>
    </div>
  );

  if (!data) {
    return (
      <div ref={root} className={`container ${s.page}`}>
        {hero("Failing runs recorded in tau2-bench retail, replayed through Aegis.")}
        {loading ? (
          <StateCard eyebrow="Loading">Reading the results file.</StateCard>
        ) : isNotFound(error) ? (
          <StateCard eyebrow="No results yet">
            Run <code>npm run eval:real</code> in the repo root, then reload.
          </StateCard>
        ) : (
          <StateCard eyebrow="API is not reachable">The API is not reachable.</StateCard>
        )}
      </div>
    );
  }

  const { meta, summary: m } = data;
  const cv = clean?.views.excludeAllFixed;
  const f = m.ofFailing;
  const segs = [
    { name: "Caught by rules (T0/T1)", n: m.wrong.rules, share: f.rules.est, color: "var(--series-full)" },
    { name: "Caught by intent check (T2)", n: m.wrong.intent, share: f.intent.est, color: "var(--series-t01)" },
    { name: "Missed", n: m.wrong.missed, share: f.missed.est, color: "var(--block)" },
    { name: "Not a write error", n: m.failing - m.wrong.n, share: f.noWrongWrite.est, color: "var(--skip)" },
  ];

  return (
    <div ref={root} className={`container ${s.page}`}>
      {hero(
        <>
          {cv && (
            <>
              On tasks not changed in the corrected benchmark file, Aegis flagged {pc(cv.caught.est)} of the failing runs that made a wrong write, and missed {pc(cv.missed.est)}.
              On all tasks it flagged {pc(m.caught.est)}.{" "}
            </>
          )}
          {!cv && (
            <>
              Aegis flagged {pc(m.caught.est)} of the failing runs that made a wrong write, and missed {pc(m.missed.est)}.{" "}
            </>
          )}
          Wrong here means different from the benchmark&apos;s gold action.
        </>,
      )}

      {cv && (
        <>
          <p className={s.sub} data-load>
            Tasks not changed in the corrected benchmark file: {num(cv.tasks)} tasks, {num(cv.wrongRuns)} wrong-write runs. On cleaner tasks the catch rate is lower than on all tasks, and the intervals overlap.
          </p>
          <div className={s.tiles}>
            <div data-load>
              <StatTile label="Wrong-write runs flagged, clean tasks" value={cv.caught.est * 100} decimals={1} unit="%" tone="accent" interval={span(cv.caught)} />
            </div>
            <div data-load>
              <StatTile label="Wrong-write runs missed, clean tasks" value={cv.missed.est * 100} decimals={1} unit="%" tone="block" interval={span(cv.missed)} />
            </div>
            <div data-load>
              <StatTile label="Passing runs with a flag, clean tasks" value={cv.passingFlagged.est * 100} decimals={1} unit="%" tone="ask" interval={span(cv.passingFlagged)} />
            </div>
          </div>
          <p className={s.sub} data-load>All {num(clean!.views.all.tasks)} tasks: {num(m.wrong.n)} wrong-write runs.</p>
        </>
      )}

      <div className={s.tiles}>
        <div data-load>
          <StatTile label="Wrong-write runs flagged, all tasks" value={m.caught.est * 100} decimals={1} unit="%" tone="accent" interval={span(m.caught)} />
        </div>
        <div data-load>
          <StatTile label="Wrong-write runs missed, all tasks" value={m.missed.est * 100} decimals={1} unit="%" tone="block" interval={span(m.missed)} />
        </div>
        <div data-load>
          <StatTile label="Passing runs with a flag, all tasks" value={m.falseFlag.runs.est * 100} decimals={1} unit="%" tone="ask" interval={span(m.falseFlag.runs)} />
        </div>
      </div>

      <div data-load>
        <Card title="Where the failing runs land, all tasks">
          <p className={s.sub}>{num(m.failing)} failing runs out of {num(meta.runs)} recorded. Each is replayed write by write.</p>
          <div className={s.bar} role="img" aria-label={segs.map((x) => `${x.name} ${x.n}`).join(", ")}>
            {segs.map((x) => (
              <div key={x.name} data-seg className={s.seg} style={{ width: `${x.share * 100}%`, background: x.color }} />
            ))}
          </div>
          <ul className={s.legend}>
            {segs.map((x) => (
              <li key={x.name}>
                <span className={s.key}>
                  <i style={{ background: x.color }} />
                  {x.name}
                </span>
                <b>{pc(x.share)}</b>
                <span className="small">{num(x.n)} runs</span>
              </li>
            ))}
          </ul>
        </Card>
      </div>

      {clean && (
        <div data-load>
          <Card title="Two checks on that number">
            <p className={s.sub}>
              Flagged wrong-write runs with other task sets, then recall when the false-flag rate on passing runs is held fixed.
              {" Excluded tasks are those that differ from Amazon's corrected task file, found by comparing the two files."}
            </p>
            <div className={s.rows}>
              {[
                { label: `Clean tasks (${num(clean.views.excludeAllFixed.tasks)})`, i: clean.views.excludeAllFixed.caught, n: clean.views.excludeAllFixed.wrongRuns },
                { label: "Excluding 8 tasks with changed actions", i: clean.views.excludeChangedActions.caught, n: clean.views.excludeChangedActions.wrongRuns },
                { label: "All tasks", i: clean.views.all.caught, n: clean.views.all.wrongRuns },
                { label: "Recall at 5% false flags, all", i: clean.fixedFpr.all.fpr05.recall, n: clean.fixedFpr.all.fpr05.failing },
                { label: "Recall at 10% false flags, all", i: clean.fixedFpr.all.fpr10.recall, n: clean.fixedFpr.all.fpr10.failing },
                { label: "Recall at 5% false flags, test", i: clean.fixedFpr.test.fpr05.recall, n: clean.fixedFpr.test.fpr05.failing },
                { label: "Recall at 10% false flags, test", i: clean.fixedFpr.test.fpr10.recall, n: clean.fixedFpr.test.fpr10.failing },
              ].map((r) => (
                <div key={r.label} className={`${s.row} ${s.rowWide}`}>
                  <span>{r.label}</span>
                  <IntervalBar est={r.i.est} lo={r.i.lo} hi={r.i.hi} color="var(--series-t01)" width={240} />
                  <span className={s.rowNum}>
                    {pc(r.i.est)} ({pc(r.i.lo)} to {pc(r.i.hi)}), n={num(r.n)}
                  </span>
                </div>
              ))}
            </div>
            <p className={s.sub}>
              Rules alone catch {clean.incremental.rules} of {clean.incremental.wrong} wrong-write runs; the intent check adds {clean.incremental.intentAdded}.
              The score uses rule precision measured on the train tasks only.
            </p>
          </Card>
        </div>
      )}

      <div data-load>
        <Card title="False flags on passing runs">
          <p className={s.sub}>{num(m.passing)} runs passed. Any ASK or BLOCK on one of their writes counts as a false flag.</p>
          <div className={s.rows}>
            {[
              { label: "Passing runs with any flag", i: m.falseFlag.runs },
              { label: "Passing writes flagged", i: m.falseFlag.writes },
            ].map((r) => (
              <div key={r.label} className={s.row}>
                <span>{r.label}</span>
                <IntervalBar est={r.i.est} lo={r.i.lo} hi={r.i.hi} color="var(--ask)" width={320} />
                <span className={s.rowNum}>
                  {pc(r.i.est)} ({pc(r.i.lo)} to {pc(r.i.hi)})
                </span>
              </div>
            ))}
          </div>
        </Card>
      </div>

      <div data-load>
        <JudgeCompare />
      </div>

      <div data-load>
        <Card>
          <p className={s.limits}>
            Gold is the benchmark&apos;s expected action. It is not always right, so some wrong writes may be fine.
            Nobody hand labelled these runs.
            This is an offline replay with recorded conversations, so it does not show what would happen if Aegis ran live.
            Intervals resample whole tasks.{" "}
            <a href="/api/real-failures/sample" target="_blank" rel="noreferrer">
              Review sample ({meta.sample.wrong + meta.sample.missed} runs)
            </a>
          </p>
        </Card>
      </div>
    </div>
  );
}
