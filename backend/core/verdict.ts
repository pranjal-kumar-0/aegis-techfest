export type Tier = 0 | 1 | 2 | 3;
export type CheckStatus = "pass" | "warn" | "ask" | "fail" | "skip";
export type Decision = "ALLOW" | "BLOCK" | "ASK" | "ESCALATE";

export type Check = {
  id: string;
  tier: Tier;
  status: CheckStatus;
  /** short human label, same for pass and fail */
  label: string;
  /** what happened, specific to this call */
  message: string;
  /** policy sentence this check enforces, if any */
  policy?: string;
  evidence?: Record<string, unknown>;
};

export type Verdict = {
  decision: Decision;
  /** tier that made the decision; later tiers did not run */
  decidedAt: Tier;
  checks: Check[];
  /** text returned to the agent as the tool result when blocked or asked */
  reasonForAgent: string | null;
  /** wall time of verify() in microseconds, filled by the runner */
  micros: number;
};

export type Profile = "strict" | "benchmark";
