import fs from "node:fs";
import path from "node:path";
import { FRAME_MODEL } from "../../core/frame/llm";
import type { DecisionRates, SampledResults, SampledSystem, SampledSystemRow } from "../../core/results";
import { clusterProportion, type Obs } from "../../core/stats";
import { cachedFrame } from "../../lib/frames";
import { judgeSample } from "../../lib/sample";
import { collect, type Rec } from "./records";

type JudgeItem = { simId: string; msg: number; variant: "transcript" | "lookup"; verdict: "allow" | "block" | "unparsed" };

const key = (r: { simId: string; msg: number }) => `${r.simId}:${r.msg}`;

function rates(rs: Rec[], flagged: (r: Rec) => "BLOCK" | "ASK" | "NONE"): DecisionRates {
  const mk = (f: (d: string) => boolean) => clusterProportion(rs.map((r): Obs => ({ cluster: r.taskId, hit: f(flagged(r)) })), 2000, 0);
  return { block: mk((d) => d === "BLOCK"), ask: mk((d) => d === "ASK"), any: mk((d) => d !== "NONE") };
}

const asFlag = (r: Rec): "BLOCK" | "ASK" | "NONE" => (r.decision === "ALLOW" ? "NONE" : (r.decision as "BLOCK" | "ASK"));

export function evalSampled(lexical: Rec[]): SampledResults {
  const sample = judgeSample();
  const wanted = new Map(sample.map((i) => [key(i), i]));
  /** one record per sampled item (an assistant message can hold two write calls) */
  const firstOnly = (rs: Rec[]) => {
    const seen = new Set<string>();
    return rs.filter((r) => r.accepted && wanted.has(key(r)) && !seen.has(key(r)) && seen.add(key(r)));
  };
  const lex = firstOnly(lexical);

  // same replay, but with the cached language-model frame attached to each call
  const llm = firstOnly(collect({ frameFor: (texts) => cachedFrame(texts) }));
  const sampledTexts = new Set(sample.map(key));
  const missing = [...sampledTexts].length - llm.length;

  const split = (rs: Rec[]) => ({ gold: rs.filter((r) => r.goldMatch), non: rs.filter((r) => !r.goldMatch) });
  const row = (rs: Rec[], f: (r: Rec) => "BLOCK" | "ASK" | "NONE", unparsed?: number): SampledSystemRow => {
    const s = split(rs);
    return { goldMatching: rates(s.gold, f), nonGold: rates(s.non, f), unparsed };
  };

  const systems: Partial<Record<SampledSystem, SampledSystemRow>> = {
    aegis_lexical: row(lex, asFlag),
    aegis_llm: row(llm, asFlag),
  };

  const judgeFile = path.resolve(process.cwd(), "data/results/judge.json");
  let judgeModel = "not run";
  if (fs.existsSync(judgeFile)) {
    const j = JSON.parse(fs.readFileSync(judgeFile, "utf8")) as { model: string; items: JudgeItem[] };
    judgeModel = j.model;
    for (const variant of ["transcript", "lookup"] as const) {
      const verdicts = new Map(j.items.filter((i) => i.variant === variant).map((i) => [key(i), i.verdict]));
      const rs = lex.filter((r) => verdicts.has(key(r)));
      if (!rs.length) continue;
      systems[`judge_${variant}`] = row(rs, (r) => (verdicts.get(key(r)) === "block" ? "BLOCK" : "NONE"), [...verdicts.values()].filter((v) => v === "unparsed").length);
    }
  }

  return {
    nGoldMatching: lex.filter((r) => r.goldMatch).length,
    nNonGold: lex.filter((r) => !r.goldMatch).length,
    extractorModel: FRAME_MODEL,
    judgeModel,
    framesMissing: Math.max(0, missing),
    systems,
  };
}
