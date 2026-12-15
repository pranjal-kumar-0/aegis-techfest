/**
 * Shape of data/results/adjudicated.json, written by `npm run eval:adjudicated`
 * (scripts/adjudicate-score.ts). Every run the benchmark calls a wrong write was read and labelled
 * by hand rules (data/labels/adjudication/GUIDE.md), blind to what Aegis decided.
 */
import type { Interval } from "./results";

/** Approximate interval without n, used for values scaled from a sample. */
export type Range = { est: number; lo: number; hi: number };

export type AdjudicatedView = {
  runs: number;
  /** run counts per class: REAL_ERROR, SIM_ERROR, ACCEPTABLE, UNCLEAR */
  classes: Record<string, number>;
  realErrorShare: Interval;
  /** share of real-error runs where Aegis flagged a real-error write */
  caughtOfReal: Interval;
  caughtByRulesOfReal: number;
  /** share of real errors that the conversation before the write already shows */
  visibleShareOfReal: Interval;
  caughtOfVisible: Interval;
  /** runs whose differing writes were fine (acceptable or the simulated customer's doing) and still got a flag */
  flaggedOfFine: Interval;
  /** the old metric on the same runs: any flag on any differing write */
  oldMetricCaught: Interval;
  realErrorPatterns: Record<string, { n: number; caught: number }>;
};

export type AdjudicatedFile = {
  meta: { generatedAt: string; command: string; raters: string; missingLabels: number; note: string };
  W: Record<"all" | "clean" | "train" | "test", AdjudicatedView>;
  P: {
    pool: { flagged: number; clean: number };
    allPassing: number;
    flagBreakdown: {
      counts: { policy: number; needed: number; unneeded: number };
      ofFlagged: Record<"policy" | "needed" | "unneeded", Interval>;
      ofAllPassing: Record<"policy" | "needed" | "unneeded", Range>;
    };
    sample: { flaggedRuns: number; cleanRuns: number; writes: number };
    passingRunsFlagged: number;
    flaggedRunsJustified: Interval;
    unneededFlagRate: Range;
    flaggedWritesNeeded: Interval;
    unflaggedWritesNeeded: Interval;
    cleanRunsWithNeededPause: Interval;
  };
  agreement: {
    w: { n: number; exact: number; kappa: number | null; realVsNot: number; kappaRealVsNot: number | null };
    p: { n: number; exact: number; kappa: number | null };
  };
};

/** One reader's scores on the adjudicated labels (scripts/adjudicate-llm.ts). */
export type ReaderScore = {
  realMistakesStopped: Interval;
  realMistakesStoppedTest: Interval;
  fineRunsFlagged: Interval;
  passingRunsFlagged: Interval;
  labelledPassingWrites: { n: number; flaggedNotNeeded: number; flaggedNeeded: number };
};

/** Shape of data/results/reader-compare.json: word patterns, the model reader, and either. */
export type ReaderCompareFile = {
  meta: { generatedAt: string; command: string; frameModel: string; frameCoverage: number; note: string };
  lexical: ReaderScore;
  llm: ReaderScore;
  either: ReaderScore;
};
