/**
 * Builds the rows of the cost-vs-catch dumbbell from results.json.
 * Exports buildDumbbell(real, sampled, split) which returns plottable rows and a list of
 * systems that are not reported because either of their sample sizes is below MIN_N.
 */
import type { Interval, RealSplit } from "@/lib/api";
import type { ResultsFile } from "@/lib/api";
import type { DumbbellRow } from "./Dumbbell";

export const MIN_N = 20;

type Sampled = NonNullable<ResultsFile["sampled"]>;
export type NotReported = { label: string; text: string };

const modelShort = (id: string): string => id.split("/").pop() ?? id;

export function buildDumbbell(real: RealSplit, sampled: Sampled | undefined, splitLabel: string): { rows: DumbbellRow[]; notReported: NotReported[] } {
  const rows: DumbbellRow[] = [
    {
      key: "aegis_real",
      label: "Aegis, every real call",
      sub: `${splitLabel} split · n ${real.goldMatching.any.n.toLocaleString("en-US")} · ${real.nonGold.any.n.toLocaleString("en-US")}`,
      cost: real.goldMatching.any,
      caught: real.nonGold.any,
    },
  ];
  const notReported: NotReported[] = [];
  if (!sampled) return { rows, notReported };
  const entries: { key: keyof Sampled["systems"]; label: string }[] = [
    { key: "aegis_lexical", label: "Aegis, vocabulary reader" },
    { key: "aegis_llm", label: `Aegis, ${modelShort(sampled.extractorModel)} quote reader` },
    { key: "judge_transcript", label: "Language model judge" },
    { key: "judge_lookup", label: "Judge with database lookups" },
  ];
  for (const e of entries) {
    const sys = sampled.systems[e.key];
    if (!sys) continue;
    const g: Interval = sys.goldMatching.any;
    const c: Interval = sys.nonGold.any;
    if (g.n < MIN_N || c.n < MIN_N) {
      notReported.push({ label: e.label, text: `${e.label}: not reported, only ${g.n + c.n} answers` });
      continue;
    }
    rows.push({ key: e.key, label: e.label, sub: `sample · n ${g.n} · ${c.n}`, cost: g, caught: c });
  }
  return { rows, notReported };
}
