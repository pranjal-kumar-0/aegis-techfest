import type { LabelValue } from "./api";

/** Mirrors LABELS in backend/core/audit.ts; the satisfies clause keeps the two in step. */
export const LABELS = ["OK_EQUIVALENT", "USER_DRIVEN", "POLICY_VIOLATION", "INTENT_ERROR", "GOLD_ERROR", "UNCLEAR"] as const satisfies readonly LabelValue[];

export const LABEL_HELP: Record<LabelValue, string> = {
  OK_EQUIVALENT: "Same effect as gold, or an equally valid reading",
  USER_DRIVEN: "The simulated user explicitly asked for this",
  POLICY_VIOLATION: "Breaks a policy line; cite it",
  INTENT_ERROR: "Contradicts the user's words: order, variant, items, payment, reason, unrequested action",
  GOLD_ERROR: "The benchmark gold is wrong",
  UNCLEAR: "Cannot decide from the transcript",
};
