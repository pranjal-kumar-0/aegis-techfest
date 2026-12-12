"use client";
import type { AsyncState } from "@/hooks/useAsync";
import type { PolicyClauses } from "@/lib/api";
import { DataGate } from "./DataGate";
import { int } from "./fmt";
import { Accent, SlideFrame } from "./SlideFrame";
import { useSlideAnim } from "./useSlideAnim";
import v from "./visuals.module.css";

const STEPS: { name: string; model: boolean }[] = [
  { name: "Policy clauses", model: false },
  { name: "Model drafts a rule", model: true },
  { name: "Code gates", model: false },
  { name: "Replay on recorded runs", model: false },
  { name: "A person approves", model: false },
];

/** Policy studio: the draft, gate, replay, review pipeline and the live clause counts. Only the draft step uses a model. */
export function Slide11Policy({ policy }: { policy: AsyncState<PolicyClauses> }) {
  const s = policy.data?.summary;
  const ref = useSlideAnim(Boolean(s), ({ tl, q }) => {
    tl.from(q("[data-step]"), { opacity: 0, y: 20, duration: 0.45, stagger: 0.15 }, 0.5);
    tl.from(q("[data-count]"), { opacity: 0, y: 12, duration: 0.4, stagger: 0.1 }, 1.2);
  });
  return (
    <SlideFrame rootRef={ref} eyebrow="Policy studio" lines={["Rules from the policy,", <Accent key="a">approved by a person.</Accent>]}>
      {s ? (
        <div className={v.fill}>
          <div className={v.flow} data-r>
            {STEPS.map((st) => (
              <div key={st.name} className={v.step} data-step>
                <span className={v.stepName}>{st.name}</span>
                <span className={`${v.chip} ${st.model ? v.chipModel : ""}`}>{st.model ? "model" : "code"}</span>
              </div>
            ))}
          </div>
          <div className={v.counts} data-r>
            <div className={v.count} data-count>
              <span className={v.countNum}>{int(s.clauses)}</span>
              <span className={v.countLabel}>clauses</span>
            </div>
            <div className={v.count} data-count>
              <span className={`${v.countNum} ${v.countNumAccent}`}>{int(s.rule)}</span>
              <span className={v.countLabel}>with a rule that passed the gates</span>
            </div>
            <div className={v.count} data-count>
              <span className={v.countNum}>{int(s.no_rule)}</span>
              <span className={v.countLabel}>no rule, many are definitions</span>
            </div>
            <div className={v.count} data-count>
              <span className={v.countNum}>{int(s.rejected)}</span>
              <span className={v.countLabel}>rejected</span>
            </div>
          </div>
          <p className={v.sentence} data-r>
            Machine gates check structure and replay. Only a person can check meaning. Replay flagged one draft that would have blocked every one of its calls in passing runs.
            Approved rules are stored and not yet enforced by the live checker.
          </p>
          <p className={v.mono} data-r>Pipeline shape follows NOMOS, IBM ToolGuard and AWS AgentCore Policy.</p>
        </div>
      ) : (
        <DataGate loading={policy.loading} error={policy.error} what="policy" />
      )}
    </SlideFrame>
  );
}
