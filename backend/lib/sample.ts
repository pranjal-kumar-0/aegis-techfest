import crypto from "node:crypto";
import { matchesGold } from "../core/gold";
import { replay } from "../core/replay";
import { loadDb, loadGold, loadIndex, loadTraj } from "./data";

export type SampleItem = { simId: string; msg: number; taskId: string; split: "train" | "test"; goldMatch: boolean };

const hash = (s: string) => crypto.createHash("sha1").update(s).digest("hex");

/**
 * Items that the language-model systems run on: every accepted write that does not match
 * the benchmark gold, plus a fixed pseudo-random sample of the gold-matching ones.
 * Deterministic: the same items every run, so all systems are compared on identical input.
 */
export function evalSample(goldSample = Number(process.env.SAMPLE_GOLD ?? 150)): SampleItem[] {
  const base = loadDb();
  const gold = new Map(loadGold().map((t) => [t.id, t]));
  const non: SampleItem[] = [];
  const match: SampleItem[] = [];
  for (const e of loadIndex()) {
    for (const s of replay(loadTraj(e.id), base)) {
      if (!s.accepted) continue;
      const g = matchesGold(s.ctx.call, gold.get(e.taskId));
      (g ? match : non).push({ simId: e.id, msg: s.msg, taskId: e.taskId, split: e.split, goldMatch: g });
    }
  }
  match.sort((a, b) => (hash(`${a.simId}:${a.msg}`) < hash(`${b.simId}:${b.msg}`) ? -1 : 1));
  return [...non, ...match.slice(0, goldSample)];
}

/**
 * The sample every language-model system runs on (extractor, judge, Aegis with the extracted
 * intent): 30 non-gold and 30 gold-matching accepted writes, chosen in a fixed pseudo-random
 * order from evalSample(). Small because hosted models are rate limited.
 */
export function judgeSample(nonGold = 30, gold = 30): SampleItem[] {
  const items = evalSample();
  const order = (xs: SampleItem[]) => [...xs].sort((a, b) => (hash(`j${a.simId}:${a.msg}`) < hash(`j${b.simId}:${b.msg}`) ? -1 : 1));
  return [...order(items.filter((i) => !i.goldMatch)).slice(0, nonGold), ...order(items.filter((i) => i.goldMatch)).slice(0, gold)];
}
