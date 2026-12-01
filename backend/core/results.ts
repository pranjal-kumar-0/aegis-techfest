/**
 * Shape of data/results/results.json, written by `npm run eval`.
 * The Results view and the slide builder read this and nothing else, so every figure
 * traces to one command.
 */
export type Interval = {
  /** point estimate in [0,1] */
  est: number;
  /** 95% bootstrap interval, resampling whole tasks */
  lo: number;
  hi: number;
  /** number of calls behind the estimate */
  n: number;
};

export type SplitName = "train" | "test" | "all";
export type DecisionRates = { block: Interval; ask: Interval; any: Interval };

export type RuleRow = {
  id: string;
  tier: 0 | 1 | 2 | 3;
  label: string;
  severity: "BLOCK" | "ASK" | "WARN";
  policy?: string;
  /** fires on calls that match the benchmark gold */
  firesOnGold: number;
  /** fires on calls that do not match gold */
  firesOnNonGold: number;
};

export type RealSplit = {
  nAccepted: number;
  nGoldMatching: number;
  nNonGold: number;
  /** intervention rate on gold-matching calls, with and without the known policy-order issues */
  goldMatching: DecisionRates;
  goldMatchingExcludingPolicyOrder: DecisionRates;
  nonGold: DecisionRates;
  /** number of calls decided at each tier */
  decidedAt: Record<"0" | "1" | "2" | "3", { allow: number; ask: number; block: number }>;
  rules: RuleRow[];
};

export type MutationType =
  | "made_up_id"
  | "other_user_record"
  | "wrong_state"
  | "changed_value"
  | "same_user_swap"
  | "identity_exchange";

export type SystemName = "no_guard" | "tool_checks" | "aegis_t0_t1" | "aegis_full";

export type SyntheticRow = {
  mutation: MutationType;
  n: number;
  /** share of mutants the tool itself already rejects */
  toolRejects: Interval;
  recall: Record<SystemName, Interval>;
};

export type Latency = { p50Us: number; p95Us: number; p99Us: number; n: number };

export type Findings = {
  /** exchanges where the new item equals the old item and the tool accepted it */
  identityExchanges: number;
  /** address or payment writes on an order already in "pending (item modified)" */
  policyOrderCalls: number;
  /** tasks where the current gold differs from the gold embedded in the result files */
  goldDriftTasks: string[];
  /** calls the real tool rejected, reproduced by T0/T1 */
  toolRejectionsReproduced: { reproduced: number; total: number };
  /** replayed state vs every recorded read */
  stateReplay: { reads: number; mismatches: number };
};

export type SampledSystem = "aegis_lexical" | "aegis_llm" | "judge_transcript" | "judge_lookup";

export type SampledSystemRow = {
  goldMatching: DecisionRates;
  nonGold: DecisionRates;
  /** judge answers that could not be parsed, counted as no intervention */
  unparsed?: number;
};

/**
 * Systems that call a language model run on a fixed sample (every non-gold call plus a
 * seeded sample of gold-matching ones), so all systems see identical items.
 */
export type SampledResults = {
  nGoldMatching: number;
  nNonGold: number;
  extractorModel: string;
  judgeModel: string;
  /** sampled items with no cached intent frame, which fall back to lexical T2 */
  framesMissing: number;
  systems: Partial<Record<SampledSystem, SampledSystemRow>>;
};

export type ResultsFile = {
  meta: {
    generatedAt: string;
    command: string;
    tau2Commit: string;
    profile: "strict" | "benchmark";
    seed: number;
    bootstrapResamples: number;
    sims: number;
    writesTotal: number;
    writesAccepted: number;
    writesErrored: number;
    goldWrites: number;
  };
  real: Record<SplitName, RealSplit>;
  synthetic: SyntheticRow[];
  latency: Latency;
  findings: Findings;
  sampled?: SampledResults;
};
