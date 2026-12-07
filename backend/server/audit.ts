import { Hono } from "hono";
import { z } from "zod";
import { LABELS, present, type Label } from "../core/audit";
import { cohenKappa } from "../core/kappa";
import { resolvedLabels } from "../core/resolve";
import { appendLabel, loadUnits, readLabels } from "../lib/labels";

export const auditRoutes = new Hono();

const latestByLabeller = (labels: Label[]) => {
  const m = new Map<string, Map<string, Label>>();
  for (const l of labels) {
    const u = m.get(l.unitId) ?? new Map<string, Label>();
    u.set(l.labeller, l);
    m.set(l.unitId, u);
  }
  return m;
};

auditRoutes.get("/units", (c) => {
  const reveal = c.req.query("reveal") === "1";
  const who = c.req.query("labeller");
  const labels = readLabels();
  const by = latestByLabeller(labels);
  return c.json(
    loadUnits().map((u) => {
      const mine = by.get(u.id);
      const { transcript, expanded, ...head } = present(u, reveal);
      return {
        ...head,
        messages: transcript.length,
        labelCount: mine?.size ?? 0,
        ...(who ? { labels: mine?.has(who) ? [mine.get(who)] : [] } : {}),
      };
    }),
  );
});

auditRoutes.get("/units/:id", (c) => {
  const u = loadUnits().find((x) => x.id === c.req.param("id"));
  if (!u) return c.json({ error: "unknown unit" }, 404);
  return c.json(present(u, c.req.query("reveal") === "1"));
});

const LabelBody = z.object({
  unitId: z.string().min(1),
  labeller: z.string().trim().min(1).max(40),
  label: z.enum(LABELS),
  rationale: z.string().max(2000).default(""),
  adjudicated: z.boolean().optional(),
});

auditRoutes.post("/labels", async (c) => {
  if (process.env.NODE_ENV === "production") return c.json({ error: "labelling is disabled in production" }, 403);
  const body = LabelBody.safeParse(await c.req.json().catch(() => null));
  if (!body.success) return c.json({ error: body.error.issues }, 400);
  if (!loadUnits().some((u) => u.id === body.data.unitId)) return c.json({ error: "unknown unit" }, 404);
  const line: Label = { ...body.data, at: new Date().toISOString() };
  appendLabel(line);
  return c.json(line, 201);
});

auditRoutes.get("/agreement", (c) => {
  const labels = readLabels();
  const by = latestByLabeller(labels);
  const counts: Record<string, number> = {};
  const active = new Map<string, number>();
  for (const [, m] of by)
    for (const l of m.values()) {
      counts[l.label] = (counts[l.label] ?? 0) + 1;
      active.set(l.labeller, (active.get(l.labeller) ?? 0) + 1);
    }
  const top = [...active].sort((a, b) => b[1] - a[1]).slice(0, 2).map(([n]) => n);
  let kappa: number | null = null;
  let shared = 0;
  if (top.length === 2) {
    const a: string[] = [];
    const b: string[] = [];
    for (const m of by.values()) {
      const x = m.get(top[0]!);
      const y = m.get(top[1]!);
      if (x && y) {
        a.push(x.label);
        b.push(y.label);
      }
    }
    shared = a.length;
    kappa = cohenKappa(a, b);
  }
  const resolved = resolvedLabels(labels);
  const needsAdjudication = [...by]
    .filter(([id, m]) => m.size >= 2 && !resolved.has(id))
    .map(([id]) => id);
  return c.json({ counts, labellers: top, sharedUnits: shared, kappa, needsAdjudication });
});
