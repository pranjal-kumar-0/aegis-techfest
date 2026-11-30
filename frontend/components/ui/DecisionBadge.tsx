/**
 * Decision as a MonoTag with a plain sublabel. Props: decision ("ALLOW" | "ASK" | "BLOCK" |
 * "ESCALATE"), sub? (false hides the sublabel, default shown), stacked? (sublabel under the tag).
 * Also exports DECISION_TONE and DECISION_SUB for reuse.
 */
import type { Decision } from "@/lib/api";
import { MonoTag, type Tone } from "./MonoTag";
import s from "./ui.module.css";

export const DECISION_TONE: Record<Decision, Tone> = { ALLOW: "allow", ASK: "ask", BLOCK: "block", ESCALATE: "dark" };
export const DECISION_SUB: Record<Decision, string> = {
  ALLOW: "runs",
  ASK: "asks the customer first",
  BLOCK: "stopped",
  ESCALATE: "goes to careful review",
};

export function DecisionBadge({ decision, sub = true, stacked }: { decision: Decision; sub?: boolean; stacked?: boolean }) {
  return (
    <span className={`${s.badge} ${stacked ? s.badgeColumn : ""}`}>
      <MonoTag tone={DECISION_TONE[decision]} dot>
        {decision}
      </MonoTag>
      {sub ? <span className={s.badgeSub}>{DECISION_SUB[decision]}</span> : null}
    </span>
  );
}
