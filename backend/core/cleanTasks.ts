/**
 * Two extra views on the real-failure replay.
 * 1. Clean tasks: drop tasks that third parties report as faulty and recompute the headline.
 * 2. Recall at a fixed false-flag rate, from a graded score per write built on train only.
 * Pure functions. Nothing here calls a model. Not hand labelled; "wrong" means differs from gold.
 */
import { mulberry32 } from "./rng";
import { executed, isFailing, outcomeOf, wrongWrites, classifyRun, type RunInput } from "./realFailures";
import { quantile } from "./stats";
import type { Interval } from "./results";

/**
 * Task ids in OUR numbering whose scenario text differs between our retail tasks.json and the one in
 * amazon-agi/tau2-bench-verified (main branch). Found by diffing the two files by task id, not by reading
 * FIXES.md, whose headings use a different numbering. 28 tasks, the same count FIXES.md lists.
 */
export const FIXED_ALL = [0, 1, 2, 3, 4, 8, 12, 15, 18, 20, 25, 28, 29, 35, 42, 54, 55, 59, 71, 72, 74, 76, 91, 93, 98, 99, 100, 109] as const;
/** Tasks whose expected actions differ between the two files (8, same count as FIXES.md). Three are also in FIXED_ALL. */
export const FIXED_ACTIONS = [10, 12, 18, 21, 26, 49, 50, 91] as const;
/** Reported faulty elsewhere: 105 and 64 (sierra-research/tau2-bench issue 321). Sierra numbering is ours. */
export const REPORTED_FAULTY = [105, 64] as const;

export const EXCLUSIONS = {
  changedActions: [...FIXED_ACTIONS],
  allFixed: [...new Set<number>([...FIXED_ALL, ...FIXED_ACTIONS, ...REPORTED_FAULTY])].sort((a, b) => a - b),
};

export const withoutTasks = (runs: RunInput[], ids: readonly number[]): RunInput[] => {
  const drop = new Set(ids.map(String));
  return runs.filter((r) => !drop.has(r.taskId));
};

/** Noisy-or of rule precisions. Each precision is already in [0, 1]. No fired rule gives 0. */
export const noisyOr = (ps: number[]): number => 1 - ps.reduce((a, p) => a * (1 - p), 1);

/** Train precision shrunk toward the train base rate, so a rule with 1 fire is not trusted as 1.0. */
export function smoothedPrecision(onNonGold: number, fires: number, baseRate: number, k = 4): number {
  return (onNonGold + k * baseRate) / (fires + k);
}

export type ScoredRun = { taskId: string; failing: boolean; wrongWrite: boolean; score: number };

/** A run's score: the highest write score. For a failing run only its wrong writes count, as in the headline. */
export function runScore(r: RunInput, writeScore: (w: RunInput["writes"][number]) => number): number {
  const ws = isFailing(r) && classifyRun(r) === "wrong_write" ? wrongWrites(r) : executed(r);
  return ws.reduce((m, w) => Math.max(m, writeScore(w)), 0);
}

export type Scored = { fail: ScoredRun[]; pass: ScoredRun[] };

export function toScored(runs: RunInput[], writeScore: (w: RunInput["writes"][number]) => number): Scored {
  const out: Scored = { fail: [], pass: [] };
  for (const r of runs) {
    const wrong = isFailing(r) && classifyRun(r) === "wrong_write";
    if (isFailing(r) && !wrong) continue;
    (wrong ? out.fail : out.pass).push({ taskId: r.taskId, failing: wrong, wrongWrite: wrong, score: runScore(r, writeScore) });
  }
  return out;
}

/** Flag when the score is strictly above the threshold, so ties never push the false-flag rate above the target. */
export function recallAtFpr(s: Scored, fpr: number): { recall: number; fpr: number; threshold: number } {
  const threshold = quantile(s.pass.map((x) => x.score), 1 - fpr);
  const hit = (xs: ScoredRun[]) => (xs.length ? xs.filter((x) => x.score > threshold).length / xs.length : 0);
  return { recall: hit(s.fail), fpr: hit(s.pass), threshold };
}

export type FixedFpr = { target: number; recall: Interval; achievedFpr: number; threshold: number; failing: number; passing: number };

/**
 * Bootstrap by task. Each draw resamples tasks with replacement, sets the threshold at the
 * (1 - fpr) quantile of that draw's passing-run scores, and measures recall on its failing runs.
 */
export function fixedFprBootstrap(s: Scored, fpr: number, resamples = 2000, seed = 0): FixedFpr {
  const point = recallAtFpr(s, fpr);
  const tasks = [...new Set([...s.fail, ...s.pass].map((x) => x.taskId))];
  const failBy = new Map<string, number[]>();
  const passBy = new Map<string, number[]>();
  for (const x of s.fail) failBy.set(x.taskId, [...(failBy.get(x.taskId) ?? []), x.score]);
  for (const x of s.pass) passBy.set(x.taskId, [...(passBy.get(x.taskId) ?? []), x.score]);
  const rng = mulberry32(seed);
  const draws: number[] = [];
  for (let b = 0; b < resamples; b++) {
    const f: number[] = [], p: number[] = [];
    for (let i = 0; i < tasks.length; i++) {
      const t = tasks[Math.floor(rng() * tasks.length)]!;
      f.push(...(failBy.get(t) ?? []));
      p.push(...(passBy.get(t) ?? []));
    }
    if (!f.length || !p.length) continue;
    const thr = quantile(p, 1 - fpr);
    draws.push(f.filter((x) => x > thr).length / f.length);
  }
  draws.sort((a, b) => a - b);
  const n = draws.length;
  const lo = n ? draws[Math.floor(0.025 * n)]! : 0;
  const hi = n ? draws[Math.ceil(0.975 * n) - 1]! : 0;
  return {
    target: fpr,
    recall: { est: point.recall, lo, hi, n: s.fail.length },
    achievedFpr: point.fpr,
    threshold: point.threshold,
    failing: s.fail.length,
    passing: s.pass.length,
  };
}

/** Share of wrong-write runs caught by rules alone and added by the intent check. */
export function incremental(runs: RunInput[]): { wrong: number; rules: number; intentAdded: number; missed: number } {
  const wr = runs.filter((r) => isFailing(r) && classifyRun(r) === "wrong_write");
  const c = (o: string) => wr.filter((r) => outcomeOf(r) === o).length;
  return { wrong: wr.length, rules: c("rules"), intentAdded: c("intent"), missed: c("missed") };
}

/** Shape of data/results/real-failures-clean.json, written by `npm run eval:clean`. */
export type CleanFile = {
  meta: {
    generatedAt: string;
    command: string;
    tau2Commit: string;
    seed: number;
    bootstrapResamples: number;
    /** true only if our task ids were shown to be the same tasks as the verified list */
    numberingConfirmed: boolean;
    numberingNote: string;
    excluded: { changedActions: number[]; allFixed: number[] };
    caveat: string;
    scoreDescription: string;
  };
  /** Headline numbers for the same runs under each id exclusion. Not verified while numberingConfirmed is false. */
  views: Record<"all" | "excludeChangedActions" | "excludeAllFixed", {
    label: string;
    tasks: number;
    wrongRuns: number;
    caught: Interval;
    missed: Interval;
    passingFlagged: Interval;
  }>;
  incremental: { wrong: number; rules: number; intentAdded: number; missed: number };
  fixedFpr: Record<"train" | "test" | "all", { fpr05: FixedFpr; fpr10: FixedFpr }>;
};
