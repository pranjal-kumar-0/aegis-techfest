/**
 * Right pane of the policy studio: the clause, its draft rule in plain English, the gate result,
 * replay numbers and the Approve and Reject buttons. Props: clause, replay (stats for its rule or
 * undefined while loading), replayLoading, busy, onDecide. Numbers come from the API, never invented.
 */
import type { PolicyClause, PolicyReplay } from "@/lib/api";
import { Card, Eyebrow, MonoTag } from "@/components/ui";
import { pct } from "@/lib/inView";
import s from "./policy.module.css";

type Stats = PolicyReplay["rules"][number];
const n = (x: number) => x.toLocaleString("en-US");
const refused = (c: Stats["passing"]) => c.block + c.ask;

function Replay({ stats, loading }: { stats: Stats | undefined; loading: boolean }) {
  if (!stats) return <p className={s.muted}>{loading ? "Replaying recorded calls..." : "No replay numbers yet."}</p>;
  const rate = stats.passingRefusalRate;
  return (
    <div className={s.replay}>
      <div>
        <b>{n(refused(stats.passing))}</b> of {n(stats.passing.calls)}
        <span>calls in passing runs it would stop{rate !== null ? ` (${pct(rate)})` : ""}</span>
      </div>
      <div>
        <b>{n(refused(stats.failing))}</b> of {n(stats.failing.calls)}
        <span>calls in failing runs it would stop</span>
      </div>
      <div>
        <b>{n(stats.newlyFlagged)}</b>
        <span>stopped here, allowed by the built-in rules</span>
      </div>
      <div>
        <b>{n(stats.alsoStopped)}</b>
        <span>stopped here and by the built-in rules</span>
      </div>
      {stats.flagged ? (
        <p className={s.alert}>This rule stops 90% or more of the calls in passing runs. It is probably wrong.</p>
      ) : null}
    </div>
  );
}

export function RuleDetail({ clause, replay, replayLoading, busy, onDecide }: { clause: PolicyClause; replay: Stats | undefined; replayLoading: boolean; busy: boolean; onDecide: (d: "approve" | "reject") => void }) {
  const rejected = clause.status === "rejected";
  const gate = clause.status === "rule" ? (clause.flags.length ? "flag" : "pass") : rejected ? "reject" : null;
  return (
    <Card className={s.detail} eyebrow={`${clause.section} · line ${clause.line}`} title="Clause">
      <blockquote className={s.quote}>{clause.text}</blockquote>

      {clause.status === "rule" ? (
        <>
          <Eyebrow>Draft rule</Eyebrow>
          <p className={s.plain}>{clause.plain}</p>
          <div className={s.tags}>
            <MonoTag tone={clause.severity === "BLOCK" ? "block" : clause.severity === "ASK" ? "ask" : "neutral"}>{clause.severity}</MonoTag>
            <MonoTag tone={gate === "pass" ? "allow" : "ask"} dot>
              gates {gate}
            </MonoTag>
            <MonoTag>{clause.agree} of 3 runs agree</MonoTag>
          </div>
          {clause.flags.map((f, i) => (
            <p key={i} className={s.alert}>
              {f.detail}
            </p>
          ))}
          <Eyebrow>Replay</Eyebrow>
          <Replay stats={replay} loading={replayLoading} />
          <div className={s.actions}>
            <button type="button" className="btn btn-primary" disabled={busy || clause.review === "approved"} onClick={() => onDecide("approve")}>
              {clause.review === "approved" ? "Approved" : "Approve"}
            </button>
            <button type="button" className="btn" disabled={busy || clause.review === "rejected"} onClick={() => onDecide("reject")}>
              {clause.review === "rejected" ? "Rejected" : "Reject"}
            </button>
            <span className={s.muted}>{clause.review === "pending" ? "Waiting for a person to read it." : null}</span>
          </div>
        </>
      ) : null}

      {clause.status === "no_rule" ? (
        <div className={s.gap}>
          <Eyebrow>No rule{clause.unstable ? " · runs disagreed" : ""}</Eyebrow>
          <p className={s.plain}>{clause.reason ?? "The model gave no reason."}</p>
          <p className={s.muted}>This sentence is not checked by any drafted rule.</p>
        </div>
      ) : null}

      {rejected ? (
        <>
          <Eyebrow>Rejected by the gates</Eyebrow>
          <ul className={s.reasons}>
            {clause.rejections.map((r, i) => (
              <li key={i}>
                <MonoTag tone="block">{r.code}</MonoTag> {r.detail}
              </li>
            ))}
          </ul>
          {clause.rawRule ? <pre className={s.raw}>{JSON.stringify({ tool: clause.rawRule.tool, conditions: clause.rawRule.conditions }, null, 1)}</pre> : null}
        </>
      ) : null}

      {clause.status === "undrafted" ? <p className={s.muted}>Not drafted yet. Run npm run policy:draft.</p> : null}

      <p className={s.foot}>Gates check structure and replay counts calls. Only a person can check that a rule means what its sentence says.</p>
    </Card>
  );
}
