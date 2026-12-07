import { Hono } from "hono";
import type { ZodIssue } from "zod";
import { checkCall, type StateSource } from "../../core/check";
import { indexDb, type DbIndex } from "../../core/db";
import { harvestRecords, mergeDb } from "../../core/records";
import type { Db, Message, ToolCall } from "../../core/types";
import type { Check, Verdict } from "../../core/verdict";
import { apiError, type Issue } from "../middleware/errors";
import type { Env } from "../types";
import { CheckRequestSchema, type CheckRequestIn, type CheckResultOut } from "./schemas";

export type V1Deps = { reference: DbIndex | null; dataset: string | null; engine: string };

export const TIER_LABELS = ["Shape and existence", "Policy and ownership", "Matches what the user asked"] as const;

const toIssues = (issues: ZodIssue[]): Issue[] => issues.map((i) => ({ path: i.path.map(String).join("."), message: i.message }));

export function toCoreMessages(messages: CheckRequestIn["messages"], callId: string): Message[] {
  const out: Message[] = messages.map((m): Message => {
    if (m.role === "user") return { role: "user", content: m.content };
    if (m.role === "tool") return { role: "tool", callId: m.toolCallId, content: m.content, error: m.error ?? false };
    return { role: "assistant", content: m.content ?? null, calls: (m.toolCalls ?? []).map((c) => ({ id: c.id, name: c.name, args: c.args })) };
  });
  const last = out[out.length - 1];
  if (last && last.role === "assistant" && last.calls.some((c) => c.id === callId)) out.pop();
  return out;
}

type Outcome = CheckResultOut["tiers"][number]["outcome"];
const RANK: Record<Outcome, number> = { not_run: 0, pass: 1, ask: 2, fail: 3 };

function tierOutcome(checks: Check[], tier: 0 | 1 | 2): Outcome {
  let worst: Outcome = "not_run";
  for (const c of checks) {
    if (c.tier !== tier) continue;
    const o: Outcome = c.status === "fail" ? "fail" : c.status === "ask" ? "ask" : "pass";
    if (RANK[o] > RANK[worst]) worst = o;
  }
  return worst;
}

const asTier = (t: number): 0 | 1 | 2 => (t >= 2 ? 2 : (t as 0 | 1));

export function toResult(
  id: string,
  kind: "write" | "read" | "unknown",
  name: string,
  verdict: Verdict | null,
  resolved: { id: string; kind: string; data: Record<string, unknown> }[],
  sessionUser: string | null,
  profile: "strict" | "benchmark",
  micros: number,
  latencyMs: number,
  version: CheckResultOut["version"],
): CheckResultOut {
  const checks = verdict ? verdict.checks.filter((c) => c.tier <= 2) : [];
  return {
    id: `chk_${id}`,
    decision: !verdict || verdict.decision === "ALLOW" ? "ALLOW" : verdict.decision === "BLOCK" ? "BLOCK" : "ASK",
    reason: verdict ? verdict.reasonForAgent : null,
    call: { name, kind },
    decidedAt: verdict ? asTier(verdict.decidedAt) : null,
    tiers: ([0, 1, 2] as const).map((t) => ({ tier: t, label: TIER_LABELS[t], outcome: tierOutcome(checks, t) })),
    checks: checks.map((c) => ({
      id: c.id,
      tier: asTier(c.tier),
      status: c.status,
      label: c.label,
      message: c.message,
      ...(c.policy ? { policy: c.policy } : {}),
      ...(c.evidence ? { evidence: c.evidence } : {}),
    })),
    resolved: resolved.map((r) => ({ id: r.id, kind: r.kind as CheckResultOut["resolved"][number]["kind"], data: r.data })),
    sessionUser,
    profile,
    latencyMs,
    checkMicros: micros,
    version,
  };
}

export function createV1(deps: V1Deps): Hono<Env> {
  const v1 = new Hono<Env>();

  v1.post("/check", async (c) => {
    const t0 = performance.now();
    const raw = await c.req.json().catch(() => undefined);
    if (raw === undefined) return apiError(c, 400, "invalid_request", "Body must be valid JSON.");
    const parsed = CheckRequestSchema.safeParse(raw);
    if (!parsed.success) return apiError(c, 400, "invalid_request", "Request does not match the schema.", toIssues(parsed.error.issues));
    const req = parsed.data;

    const call: ToolCall = { id: req.call.id ?? "call_0", name: req.call.name, args: req.call.args };
    const messages = toCoreMessages(req.messages, call.id);
    const state = req.state ?? { source: "records" as const };
    const profile = req.profile ?? "strict";

    let source: StateSource;
    let dataset: string | null = null;
    if (state.source === "reference") {
      if (!deps.reference) return apiError(c, 400, "invalid_request", "reference dataset is not loaded on this server");
      source = { kind: "reference", base: deps.reference };
      dataset = deps.dataset;
    } else {
      const harvested: Partial<Db> = state.fromTranscript === false ? {} : harvestRecords(messages);
      source = { kind: "records", base: indexDb(mergeDb(harvested, state.records ?? {})) };
    }

    const out = checkCall({ messages, call, state: source, userId: req.userId, profile });
    const result = toResult(
      c.get("requestId"),
      out.kind,
      call.name,
      out.verdict,
      out.resolved,
      out.sessionUser,
      profile,
      out.verdict?.micros ?? 0,
      Math.round((performance.now() - t0) * 100) / 100,
      { api: "v1", engine: deps.engine, dataset },
    );
    c.set("decision", result.decision);
    return c.json(result);
  });

  return v1;
}
