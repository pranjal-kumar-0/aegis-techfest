import { mulberry32 } from "./rng";
import type { Interval } from "./results";

export type Obs = { cluster: string; hit: boolean };

/**
 * Proportion with a 95% bootstrap interval. Resamples whole clusters (tasks), because
 * trials and models of one task are correlated and calls are not independent.
 */
export function clusterProportion(obs: Obs[], resamples = 2000, seed = 0): Interval {
  const n = obs.length;
  if (n === 0) return { est: 0, lo: 0, hi: 0, n: 0 };
  const byCluster = new Map<string, { hits: number; total: number }>();
  for (const o of obs) {
    const c = byCluster.get(o.cluster) ?? { hits: 0, total: 0 };
    c.total++;
    if (o.hit) c.hits++;
    byCluster.set(o.cluster, c);
  }
  const clusters = [...byCluster.values()];
  const est = obs.filter((o) => o.hit).length / n;
  const rng = mulberry32(seed);
  const stats: number[] = [];
  for (let r = 0; r < resamples; r++) {
    let hits = 0, total = 0;
    for (let i = 0; i < clusters.length; i++) {
      const c = clusters[Math.floor(rng() * clusters.length)]!;
      hits += c.hits;
      total += c.total;
    }
    stats.push(total ? hits / total : 0);
  }
  stats.sort((a, b) => a - b);
  return { est, lo: stats[Math.floor(0.025 * resamples)]!, hi: stats[Math.ceil(0.975 * resamples) - 1]!, n };
}

export function quantile(xs: number[], q: number): number {
  if (!xs.length) return 0;
  const s = [...xs].sort((a, b) => a - b);
  return s[Math.min(s.length - 1, Math.floor(q * s.length))]!;
}
