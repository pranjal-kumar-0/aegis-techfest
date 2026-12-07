/** Files of the policy studio: the policy text, the drafted-rule snapshot and the human review log. */
import { createHash } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { splitPolicy, policyHash, type Clause } from "../core/policy/clauses";
import { buildCoverage, type CoverageRow, type CoverageSummary } from "../core/policy/coverage";
import { canon, DRAFT_PROMPT_VERSION, type DraftRecord } from "../core/policy/draft";
import { flagContradictions, gateRule } from "../core/policy/gates";
import type { GateResult, PolicyRule } from "../core/policy/types";
import { VOCABULARY_HASH } from "../core/policy/vocabulary";
import { dataDir } from "./data";

export const policyDir = () => path.join(dataDir(), "policy");
const file = (name: string, dir = policyDir()) => path.join(dir, name);

export type Snapshot = { promptVersion: string; model: string; vocabularyHash: string; policyHash: string; createdAt: string; drafts: DraftRecord[] };

export const loadPolicyText = (dir = policyDir()): string => fs.readFileSync(file("retail-policy.md", dir), "utf8");

export function loadSnapshot(dir = policyDir()): Snapshot | null {
  const f = file("drafts.json", dir);
  return fs.existsSync(f) ? (JSON.parse(fs.readFileSync(f, "utf8")) as Snapshot) : null;
}

export function saveSnapshot(drafts: DraftRecord[], policy: string, dir = policyDir()) {
  const model = [...new Set(drafts.map((d) => d.model ?? "unknown"))].sort().join(", ");
  const snap: Snapshot = { promptVersion: DRAFT_PROMPT_VERSION, model, vocabularyHash: VOCABULARY_HASH, policyHash: policyHash(policy), createdAt: new Date().toISOString(), drafts };
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(file("drafts.json", dir), JSON.stringify(snap, null, 1) + "\n");
}

export type ReviewEntry = { ruleId: string; clauseId: string; hash: string; promptVersion: string; decision: "approved" | "rejected"; version: number; at: string; rule: PolicyRule };
export type ReviewFile = { version: number; entries: ReviewEntry[] };

export const ruleHash = (r: PolicyRule): string => createHash("sha256").update(JSON.stringify(canon(r))).digest("hex").slice(0, 12);

export function loadReview(dir = policyDir()): ReviewFile {
  const f = file("review.json", dir);
  return fs.existsSync(f) ? (JSON.parse(fs.readFileSync(f, "utf8")) as ReviewFile) : { version: 0, entries: [] };
}

/** Record a decision. Each save bumps the file version; the latest decision per rule wins. */
export function saveDecision(rule: PolicyRule, decision: ReviewEntry["decision"], dir = policyDir()): ReviewFile {
  const cur = loadReview(dir);
  const version = cur.version + 1;
  const entry: ReviewEntry = { ruleId: rule.id, clauseId: rule.clauseId, hash: ruleHash(rule), promptVersion: DRAFT_PROMPT_VERSION, decision, version, at: new Date().toISOString(), rule };
  const next: ReviewFile = { version, entries: [...cur.entries.filter((e) => e.ruleId !== rule.id), entry] };
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(file("review.json", dir), JSON.stringify(next, null, 1) + "\n");
  return next;
}

export type Studio = {
  clauses: Clause[];
  drafts: Map<string, DraftRecord>;
  gates: Map<string, GateResult>;
  rows: CoverageRow[];
  summary: CoverageSummary;
  snapshot: Snapshot | null;
  /** the snapshot was drafted from a different policy text than the file now on disk */
  stale: boolean;
};

/** Clauses, drafts and gate results, computed from the files on disk. Never calls a model. */
export function loadStudio(dir = policyDir()): Studio {
  const md = loadPolicyText(dir);
  const clauses = splitPolicy(md);
  const snapshot = loadSnapshot(dir);
  const drafts = new Map((snapshot?.drafts ?? []).map((d) => [d.clauseId, d]));
  const ids = new Set(clauses.map((c) => c.id));
  const raw = clauses.flatMap((c) => {
    const d = drafts.get(c.id);
    return d?.status === "rule" && ids.has(c.id) ? [[c.id, gateRule(d.rule)] as const] : [];
  });
  const flagged = flagContradictions(raw.map(([, g]) => g));
  const gates = new Map(raw.map(([id], i) => [id, flagged[i]!]));
  const { rows, summary } = buildCoverage(clauses, [...drafts.values()], gates);
  return { clauses, drafts, gates, rows, summary, snapshot, stale: !!snapshot && snapshot.policyHash !== policyHash(md) };
}
