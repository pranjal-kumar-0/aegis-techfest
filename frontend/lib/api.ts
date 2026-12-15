/**
 * Typed client for the Aegis backend. The browser calls /api/*, which next.config.ts
 * proxies to the TS server. Only types are imported from the backend core.
 */
import type { Message } from "@core/types";
import type { Verdict, Profile } from "@core/verdict";
import type { ResultsFile } from "@core/results";
import type { RealFailuresFile } from "@core/realFailures";
import type { CleanFile } from "@core/cleanTasks";
import type { AdjudicatedFile, ReaderCompareFile } from "@core/adjudicated";
import type { AuditUnit as CoreAuditUnit, Label as AuditLabel, LabelValue } from "@core/audit";
import type { GoldAction } from "@core/types";
import type { Evaluation } from "@core/policy/evaluate";
import type { CoverageStatus } from "@core/policy/coverage";
import type { Flag, Rejection } from "@core/policy/types";

export type { Message, ToolCall, Order, User, Product, Variant, Address, PaymentMethod } from "@core/types";
export type { Verdict, Check, Decision, Tier, CheckStatus, Profile } from "@core/verdict";
export type { AuditLabel, LabelValue, GoldAction };
export type { Expanded } from "@core/expand";
export type { RealFailuresFile, CleanFile, AdjudicatedFile, ReaderCompareFile };
export type { ResultsFile, Interval, RealSplit, RuleRow, SyntheticRow, SplitName, SystemName, MutationType } from "@core/results";

export type Split = "train" | "test";

export type SimRow = {
  id: string;
  model: string;
  taskId: string;
  trial: number;
  split: Split;
  reward: number;
  writes: number;
};

export type SimStep = {
  /** index of the assistant message holding the write call */
  msg: number;
  callId: string;
  tool: string;
  args: Record<string, unknown>;
  /** the real tool accepted the call when it ran */
  accepted: boolean;
  /** the call equals the benchmark gold action */
  matchesGold: boolean;
  verdict: Verdict;
};

export type SimTask = { reasonForCall: string; knownInfo: string; split: Split };

export type SimDetail = {
  id: string;
  model: string;
  taskId: string;
  trial: number;
  reward: number;
  task: SimTask | null;
  messages: Message[];
  steps: SimStep[];
};

export type VerifyRequest = {
  simId: string;
  msg: number;
  tool: string;
  args: Record<string, unknown>;
  profile?: Profile;
};

/** Audit shapes. Labellers never see Aegis verdicts, so none of these carry one. */
export type AuditListItem = Omit<CoreAuditUnit, "transcript" | "expanded" | "goldRevealed"> & {
  /** number of transcript messages up to the call */
  messages: number;
  labelCount: number;
  /** present when the list was requested for a labeller: that labeller's latest label */
  labels?: AuditLabel[];
};

export type AuditDetail = Omit<CoreAuditUnit, "goldRevealed"> & { goldRevealed?: GoldAction[] };

export type AuditLabelBody = { unitId: string; labeller: string; label: LabelValue; rationale: string; adjudicated?: boolean };

export type Agreement = {
  counts: Record<string, number>;
  labellers: string[];
  sharedUnits: number;
  kappa: number | null;
  needsAdjudication: string[];
};

/** Policy studio. One row per clause of the policy, with its drafted rule when there is one. */
export type PolicyClause = {
  id: string;
  section: string;
  kind: "bullet" | "sentence";
  text: string;
  line: number;
  status: CoverageStatus;
  /** why there is no rule, or why the gates rejected the draft */
  reason: string | null;
  unstable: boolean;
  rejections: Rejection[];
  flags: Flag[];
  ruleId: string | null;
  plain: string | null;
  severity: "BLOCK" | "ASK" | "WARN" | null;
  rawRule: Record<string, unknown> | null;
  /** runs (of 3) that agreed with the kept draft */
  agree: number | null;
  review: "approved" | "rejected" | "pending" | null;
};

export type PolicyClauses = {
  note: string;
  meta: { model: string | null; promptVersion: string | null; draftedAt: string | null; stale: boolean; reviewVersion: number };
  summary: { clauses: number; rule: number; no_rule: number; rejected: number; undrafted: number; approved: number };
  clauses: PolicyClause[];
};

export type PolicyReplay = Evaluation & { scope: "drafts" | "approved"; note: string };
export type PolicyDecision = { ruleId: string; decision: "approved" | "rejected"; reviewVersion: number; hash: string };

export class ApiError extends Error {
  constructor(
    readonly status: number,
    message: string,
  ) {
    super(message);
    this.name = "ApiError";
  }
}

/** Accepts both the legacy `{ error: string }` and the v1 `{ error: { message } }` shapes. */
function errorMessage(body: unknown): string | undefined {
  if (!body || typeof body !== "object" || !("error" in body)) return undefined;
  const e = (body as { error: unknown }).error;
  if (typeof e === "string") return e;
  if (e && typeof e === "object" && typeof (e as { message?: unknown }).message === "string") return (e as { message: string }).message;
  return undefined;
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  let res: Response;
  try {
    res = await fetch(path, { ...init, headers: { "content-type": "application/json", ...init?.headers } });
  } catch {
    throw new ApiError(0, "The API is not reachable.");
  }
  const body: unknown = await res.json().catch(() => null);
  if (!res.ok) {
    const msg = errorMessage(body) ?? `Request failed with status ${res.status}`;
    throw new ApiError(res.status, msg);
  }
  return body as T;
}

function query(params: Record<string, string | undefined>): string {
  const q = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) if (v) q.set(k, v);
  const s = q.toString();
  return s ? `?${s}` : "";
}

export const api = {
  sims: (filter: { model?: string; split?: string } = {}) => request<SimRow[]>(`/api/sims${query(filter)}`),
  sim: (id: string) => request<SimDetail>(`/api/sims/${encodeURIComponent(id)}`),
  verify: (body: VerifyRequest) => request<Verdict>("/api/verify", { method: "POST", body: JSON.stringify(body) }),
  results: () => request<ResultsFile>("/api/results"),
  realFailures: () => request<RealFailuresFile>("/api/real-failures"),
  realFailuresClean: () => request<CleanFile>("/api/real-failures/clean"),
  adjudicated: () => request<AdjudicatedFile>("/api/real-failures/adjudicated"),
  readerCompare: () => request<ReaderCompareFile>("/api/real-failures/reader-compare"),
  auditUnits: (labeller?: string) => request<AuditListItem[]>(`/api/audit/units${query({ labeller })}`),
  auditUnit: (id: string, reveal = false) => request<AuditDetail>(`/api/audit/units/${encodeURIComponent(id)}${reveal ? "?reveal=1" : ""}`),
  postLabel: (body: AuditLabelBody) => request<AuditLabel>("/api/audit/labels", { method: "POST", body: JSON.stringify(body) }),
  agreement: () => request<Agreement>("/api/audit/agreement"),
  policyClauses: () => request<PolicyClauses>("/api/policy/clauses"),
  policyReplay: (scope: "drafts" | "approved" = "drafts") => request<PolicyReplay>(`/api/policy/replay?scope=${scope}`),
  policyDecide: (ruleId: string, decision: "approve" | "reject") => request<PolicyDecision>(`/api/policy/rules/${encodeURIComponent(ruleId)}/${decision}`, { method: "POST" }),
};

export const isNotFound = (e: unknown): boolean => e instanceof ApiError && e.status === 404;
