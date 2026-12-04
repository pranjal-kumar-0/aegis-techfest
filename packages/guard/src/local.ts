import { checkCall } from "../../../backend/core/check";
import { indexDb, type DbIndex } from "../../../backend/core/db";
import { harvestRecords, mergeDb } from "../../../backend/core/records";
import type { Db, Message, ToolCall } from "../../../backend/core/types";
import { AegisError, type Aegis, type CheckInput } from "./client";
import type { AegisMessage, CheckResult } from "./types";
import { TIER_LABELS } from "./tiers";

type Tier = 0 | 1 | 2;
type Outcome = CheckResult["tiers"][number]["outcome"];
const RANK: Record<Outcome, number> = { not_run: 0, pass: 1, ask: 2, fail: 3 };
const asTier = (t: number): Tier => (t >= 2 ? 2 : (t as 0 | 1));

function toCore(messages: AegisMessage[], callId: string): Message[] {
  const out = messages.map((m): Message => {
    if (m.role === "user") return { role: "user", content: m.content };
    if (m.role === "tool") return { role: "tool", callId: m.toolCallId, content: m.content, error: m.error ?? false };
    return { role: "assistant", content: m.content ?? null, calls: (m.toolCalls ?? []).map((c) => ({ id: c.id, name: c.name, args: c.args })) };
  });
  const last = out[out.length - 1];
  if (last && last.role === "assistant" && last.calls.some((c) => c.id === callId)) out.pop();
  return out;
}

/** Runs the checker in process: no network, same result shape. Pass `reference` to enable source "reference". */
export function createLocalAegis(opts: { reference?: Db; dataset?: string } = {}): Aegis {
  const refIndex: DbIndex | null = opts.reference ? indexDb(opts.reference) : null;
  return {
    async check(input: CheckInput): Promise<CheckResult> {
      const t0 = performance.now();
      const call: ToolCall = { id: input.call.id ?? "call_0", name: input.call.name, args: input.call.args };
      const messages = toCore(input.messages, call.id);
      const state = input.state ?? { source: "records" as const };
      const profile = input.profile ?? "strict";
      let source;
      let dataset: string | null = null;
      if (state.source === "reference") {
        if (!refIndex) throw new AegisError("invalid_request", "reference dataset is not loaded: pass `reference` to createLocalAegis", 400);
        source = { kind: "reference" as const, base: refIndex };
        dataset = opts.dataset ?? null;
      } else {
        const harvested: Partial<Db> = state.fromTranscript === false ? {} : harvestRecords(messages);
        source = { kind: "records" as const, base: indexDb(mergeDb(harvested, state.records ?? {})) };
      }
      const out = checkCall({ messages, call, state: source, userId: input.userId, profile });
      const v = out.verdict;
      const checks = v ? v.checks.filter((c) => c.tier <= 2) : [];
      const outcome = (t: Tier): Outcome => {
        let worst: Outcome = "not_run";
        for (const c of checks) {
          if (c.tier !== t) continue;
          const o: Outcome = c.status === "fail" ? "fail" : c.status === "ask" ? "ask" : "pass";
          if (RANK[o] > RANK[worst]) worst = o;
        }
        return worst;
      };
      return {
        id: `chk_local_${Math.random().toString(36).slice(2, 10)}`,
        decision: !v || v.decision === "ALLOW" ? "ALLOW" : v.decision === "BLOCK" ? "BLOCK" : "ASK",
        reason: v ? v.reasonForAgent : null,
        call: { name: call.name, kind: out.kind },
        decidedAt: v ? asTier(v.decidedAt) : null,
        tiers: ([0, 1, 2] as const).map((t) => ({ tier: t, label: TIER_LABELS[t], outcome: outcome(t) })),
        checks: checks.map((c) => ({
          id: c.id,
          tier: asTier(c.tier),
          status: c.status,
          label: c.label,
          message: c.message,
          ...(c.policy ? { policy: c.policy } : {}),
          ...(c.evidence ? { evidence: c.evidence } : {}),
        })),
        resolved: out.resolved.map((r) => ({ id: r.id, kind: r.kind as CheckResult["resolved"][number]["kind"], data: r.data })),
        sessionUser: out.sessionUser,
        profile,
        latencyMs: Math.round((performance.now() - t0) * 100) / 100,
        checkMicros: v?.micros ?? 0,
        version: { api: "v1", engine: "local", dataset },
      };
    },
  };
}
