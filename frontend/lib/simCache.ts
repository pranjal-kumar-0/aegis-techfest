/**
 * Module level cache for conversations. Details are kept for the most recent few,
 * summaries (one decision per write) for every conversation fetched so far.
 */
import { api, type Decision, type SimDetail } from "./api";

export type SimSummary = { decisions: Decision[] };

const DETAIL_LIMIT = 24;
const details = new Map<string, Promise<SimDetail>>();
const summaries = new Map<string, SimSummary>();

export function loadSim(id: string): Promise<SimDetail> {
  const hit = details.get(id);
  if (hit) {
    details.delete(id);
    details.set(id, hit);
    return hit;
  }
  const p = api.sim(id).then((d) => {
    summaries.set(id, { decisions: d.steps.map((s) => s.verdict.decision) });
    return d;
  });
  p.catch(() => details.delete(id));
  details.set(id, p);
  while (details.size > DETAIL_LIMIT) {
    const oldest = details.keys().next().value;
    if (oldest === undefined) break;
    details.delete(oldest);
  }
  return p;
}

export const cachedSummary = (id: string): SimSummary | undefined => summaries.get(id);

/** Fetch summaries for ids with bounded concurrency; calls onEach as each one lands. */
export async function scanSummaries(
  ids: string[],
  onEach: (id: string, s: SimSummary) => void,
  signal: { cancelled: boolean },
  concurrency = 6,
): Promise<void> {
  const queue = ids.filter((id) => !summaries.has(id));
  const worker = async () => {
    while (queue.length && !signal.cancelled) {
      const id = queue.shift();
      if (!id) break;
      try {
        const d = await api.sim(id);
        const s = { decisions: d.steps.map((x) => x.verdict.decision) };
        summaries.set(id, s);
        if (!signal.cancelled) onEach(id, s);
      } catch {
        /* a failed summary just leaves the badge empty */
      }
    }
  };
  await Promise.all(Array.from({ length: concurrency }, worker));
}
