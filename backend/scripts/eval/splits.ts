import { summarize, type RunInput, type Summary } from "../../core/realFailures";
import { loadIndex } from "../../lib/data";

export type SplitKey = "train" | "test" | "all";

/** Runs of one split. The split comes from the recorded index, set by task, never by results. */
export function runsOf(runs: RunInput[], split: SplitKey): RunInput[] {
  if (split === "all") return runs;
  const by = new Map(loadIndex().map((e) => [e.id, e.split]));
  return runs.filter((r) => by.get(r.simId) === split);
}

export const summariesBySplit = (runs: RunInput[]): Record<SplitKey, Summary> => ({
  train: summarize(runsOf(runs, "train")),
  test: summarize(runsOf(runs, "test")),
  all: summarize(runs),
});
