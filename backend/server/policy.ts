import { Hono } from "hono";
import { renderRule } from "../core/policy/render";
import type { GateResult, PolicyRule } from "../core/policy/types";
import { loadReview, loadStudio, ruleHash, saveDecision, type ReviewEntry } from "../lib/policy";
import { evaluateSet } from "../lib/policyReplay";

/** Policy studio API. Reads the drafted-rule snapshot from disk and never calls a model. */
export const policyRoutes = new Hono();

const NOTE =
  "Approved rules are stored for review only. The live checker still uses its hand-written rules. Machine gates check structure and replay; only a person can check that a rule means what its sentence says.";

const usable = (g: GateResult | undefined): PolicyRule | null => (g && g.status !== "reject" ? g.rule : null);

/** Latest human decision for a rule, ignored when the rule text changed since. */
function reviewOf(rule: PolicyRule | null, entries: ReviewEntry[]): "approved" | "rejected" | "pending" | null {
  if (!rule) return null;
  const e = entries.find((x) => x.ruleId === rule.id);
  return e && e.hash === ruleHash(rule) ? e.decision : "pending";
}

policyRoutes.get("/clauses", (c) => {
  const st = loadStudio();
  const review = loadReview();
  const rowById = new Map(st.rows.map((r) => [r.clauseId, r]));
  const clauses = st.clauses.map((cl) => {
    const row = rowById.get(cl.id)!;
    const rule = usable(st.gates.get(cl.id));
    const d = st.drafts.get(cl.id);
    return {
      ...cl,
      status: row.status,
      reason: row.reason,
      unstable: row.unstable,
      rejections: row.rejections,
      flags: row.flags,
      ruleId: rule?.id ?? null,
      plain: rule ? renderRule(rule) : null,
      severity: rule?.severity ?? null,
      /** a rejected draft is shown as the model wrote it so the reader can see why it failed */
      rawRule: row.status === "rejected" ? (d?.rule ?? null) : null,
      agree: d ? d.votes.agree : null,
      review: reviewOf(rule, review.entries),
    };
  });
  return c.json({
    note: NOTE,
    meta: { model: st.snapshot?.model ?? null, promptVersion: st.snapshot?.promptVersion ?? null, draftedAt: st.snapshot?.createdAt ?? null, stale: st.stale, reviewVersion: review.version },
    summary: { ...st.summary, approved: clauses.filter((x) => x.review === "approved").length },
    clauses,
  });
});

policyRoutes.get("/coverage", (c) => {
  const st = loadStudio();
  return c.json({ summary: st.summary, rows: st.rows });
});

/** Replay numbers per rule and the diff against the hand-written rules. scope=drafts (default) or approved. */
policyRoutes.get("/replay", (c) => {
  const st = loadStudio();
  const scope = c.req.query("scope") === "approved" ? "approved" : "drafts";
  const review = loadReview();
  const all = [...st.gates.values()].flatMap((g) => usable(g) ?? []);
  const rules = scope === "approved" ? all.filter((r) => reviewOf(r, review.entries) === "approved") : all;
  return c.json({ scope, note: "Hand-written rules cover far more than the drafts, so 'stopped before, allowed now' is expected.", ...evaluateSet(rules) });
});

function decide(kind: "approved" | "rejected") {
  return (c: import("hono").Context) => {
    if (process.env.NODE_ENV === "production") return c.json({ error: "review is disabled in production" }, 403);
    const ruleId = c.req.param("ruleId") ?? "";
    const rule = [...loadStudio().gates.values()].flatMap((g) => usable(g) ?? []).find((r) => r.id === ruleId);
    if (!rule) return c.json({ error: "no drafted rule with that id that passed the gates" }, 404);
    const file = saveDecision(rule, kind);
    return c.json({ ruleId, decision: kind, reviewVersion: file.version, hash: ruleHash(rule) });
  };
}
policyRoutes.post("/rules/:ruleId/approve", decide("approved"));
policyRoutes.post("/rules/:ruleId/reject", decide("rejected"));
