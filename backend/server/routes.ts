import { Hono } from "hono";
import { z } from "zod";
import { replay } from "../core/replay";
import { matchesGold } from "../core/gold";
import { verify } from "../core/verify";
import { loadDb, loadGold, loadIndex, loadTraj } from "../lib/data";
import { isWriteTool } from "../core/types";
import { loadRealFailures, loadResults } from "../lib/results";
import { auditRoutes } from "./audit";
import { policyRoutes } from "./policy";

export const api = new Hono();

api.route("/audit", auditRoutes);
api.route("/policy", policyRoutes);

api.get("/health", (c) => c.json({ ok: true }));

/** List of conversations with their write calls. Filterable by model and split. */
api.get("/sims", (c) => {
  const model = c.req.query("model");
  const split = c.req.query("split");
  const rows = loadIndex()
    .filter((e) => (!model || e.model === model) && (!split || e.split === split))
    .map((e) => ({ id: e.id, model: e.model, taskId: e.taskId, trial: e.trial, split: e.split, reward: e.reward, writes: e.writes.length }));
  return c.json(rows);
});

/** One conversation with the verifier run on every write call, in order. */
api.get("/sims/:id", (c) => {
  const id = c.req.param("id");
  let traj;
  try {
    traj = loadTraj(id);
  } catch {
    return c.json({ error: "unknown simulation" }, 404);
  }
  const gold = new Map(loadGold().map((t) => [t.id, t]));
  const task = gold.get(traj.taskId);
  const steps = [];
  for (const s of replay(traj, loadDb())) {
    const v = verify(s.ctx);
    steps.push({
      msg: s.msg,
      callId: s.ctx.call.id,
      tool: s.ctx.call.name,
      args: s.ctx.call.args,
      accepted: s.accepted,
      matchesGold: matchesGold(s.ctx.call, task),
      verdict: v,
    });
  }
  return c.json({
    id: traj.id,
    model: traj.model,
    taskId: traj.taskId,
    trial: traj.trial,
    reward: traj.reward,
    task: task ? { reasonForCall: task.reasonForCall, knownInfo: task.knownInfo, split: task.split } : null,
    messages: traj.messages,
    steps,
  });
});

const VerifyBody = z.object({
  simId: z.string(),
  /** index of the assistant message holding the call to replace */
  msg: z.number().int(),
  tool: z.string(),
  args: z.record(z.string(), z.unknown()),
  profile: z.enum(["strict", "benchmark"]).default("strict"),
});

/**
 * Lab: run the real verifier on an edited call, in the exact state the conversation was in
 * at that point. Nothing is executed.
 */
api.post("/verify", async (c) => {
  const body = VerifyBody.safeParse(await c.req.json().catch(() => null));
  if (!body.success) return c.json({ error: body.error.issues }, 400);
  const { simId, msg, tool, args, profile } = body.data;
  if (!isWriteTool(tool)) return c.json({ error: "not a write tool" }, 400);
  let traj;
  try {
    traj = loadTraj(simId);
  } catch {
    return c.json({ error: "unknown simulation" }, 404);
  }
  for (const s of replay(traj, loadDb(), profile)) {
    if (s.msg !== msg) continue;
    s.ctx.call = { ...s.ctx.call, name: tool, args };
    return c.json(verify(s.ctx));
  }
  return c.json({ error: "no write call at that message" }, 404);
});

/** Real-failure benchmark and its review sample. Written by `npm run eval:real`. */
api.get("/real-failures", (c) => {
  const r = loadRealFailures("real-failures.json");
  return r ? c.json(r) : c.json({ error: "real-failures.json not found, run npm run eval:real" }, 404);
});
/** Clean-task view and recall at a fixed false-flag rate. Written by `npm run eval:clean`. */
api.get("/real-failures/clean", (c) => {
  const r = loadRealFailures("real-failures-clean.json");
  return r ? c.json(r) : c.json({ error: "real-failures-clean.json not found, run npm run eval:clean" }, 404);
});
/** Hand adjudicated real failures (every wrong-write run read and labelled). Written by `npm run eval:adjudicated`. */
api.get("/real-failures/adjudicated", (c) => {
  const r = loadRealFailures("adjudicated.json");
  return r ? c.json(r) : c.json({ error: "adjudicated.json not found, run npm run eval:adjudicated" }, 404);
});
/** Word patterns versus the model reader on the adjudicated labels. Written by scripts/adjudicate-llm.ts. */
api.get("/real-failures/reader-compare", (c) => {
  const r = loadRealFailures("reader-compare.json");
  return r ? c.json(r) : c.json({ error: "reader-compare.json not found, run npx tsx scripts/adjudicate-llm.ts" }, 404);
});
api.get("/real-failures/sample", (c) => {
  const r = loadRealFailures("real-failures-sample.json");
  return r ? c.json(r) : c.json({ error: "real-failures-sample.json not found, run npm run eval:real" }, 404);
});

/** Everything the Results view and the slides show. Written by `npm run eval`. */
api.get("/results", (c) => {
  const r = loadResults();
  return r ? c.json(r) : c.json({ error: "results.json not found, run npm run eval" }, 404);
});
