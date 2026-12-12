"use client";
import { Accent, SlideFrame } from "./SlideFrame";
import { SlideCard } from "./SlideCard";
import { Label } from "./Quote";
import { useSlideAnim } from "./useSlideAnim";
import v from "./visuals.module.css";

const BEFORE = [
  "ScopeBlind replayed the same 1,824 runs through a pre-execution Cedar gate and found the address change gap (github.com/ScopeBlind/benchmark-replays)",
  "Policy to rules compilers: NOMOS (arXiv 2610.11030), IBM ToolGuard (2507.16459), AWS AgentCore Policy with Cedar",
  "PolicyGuard returns fixes to the agent (arXiv 2606.29225)",
  "CaMeL does proper taint tracking (arXiv 2503.18813)",
];

const OURS = [
  "The intent check: a model only reads the customer's words into quotes, code drops any quote not in the chat, code decides",
  "The measurement on real failures",
  "Two more tool gaps we did not find reported: ownership not checked, identity exchanges accepted",
  "An open TypeScript implementation with an API and SDK",
];

/** What is not new, who did it, and what we add. Our T0 and T1 checks, replay and address gap reproduce that work. */
export function Slide11Related() {
  const ref = useSlideAnim(true, ({ tl, q }) => {
    tl.from(q("[data-limit]"), { opacity: 0, x: 40, duration: 0.4, stagger: 0.08 }, 0.7);
  });
  return (
    <SlideFrame rootRef={ref} eyebrow="Related work" lines={["Not all of this is new.", <Accent key="a">Here is what is.</Accent>]}>
      <div className={v.twoCols}>
        <SlideCard data-r>
          <Label>Done before. Our T0 and T1 checks, replay and address gap reproduce and extend it.</Label>
          <ul className={`${v.limits} ${v.limitsSmall}`}>
            {BEFORE.map((t) => (
              <li key={t} data-limit>{t}</li>
            ))}
          </ul>
        </SlideCard>
        <SlideCard data-r>
          <Label>What we add</Label>
          <ul className={`${v.limits} ${v.limitsSmall}`}>
            {OURS.map((t) => (
              <li key={t} data-limit>{t}</li>
            ))}
          </ul>
        </SlideCard>
      </div>
    </SlideFrame>
  );
}
