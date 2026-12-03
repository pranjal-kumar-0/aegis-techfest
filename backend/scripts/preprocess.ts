/**
 * Reads the vendored tau2-bench files (JSON parse only, never executed) and writes
 * compact, app-ready JSON under data/compact. Run: npm run preprocess
 */
import fs from "node:fs";
import path from "node:path";
import { canon } from "../core/gold";
import { isWriteTool } from "../core/types";
import type { GoldTask, IndexEntry, Message, Trajectory, WriteRef } from "../core/types";

const TAU2 = process.env.TAU2_DIR ?? path.resolve(import.meta.dirname, "../../../vendor/tau2-bench");
const DOMAIN = path.join(TAU2, "data/tau2/domains/retail");
const RESULTS = path.join(TAU2, "data/tau2/results/final");
const OUT = path.resolve(import.meta.dirname, "../data/compact");

const MODELS: Record<string, string> = {
  "claude-3-7-sonnet-20250219_retail_default_gpt-4.1-2025-04-14_4trials.json": "claude-3.7-sonnet",
  "gpt-4.1-2025-04-14_retail_default_gpt-4.1-2025-04-14_4trials.json": "gpt-4.1",
  "gpt-4.1-mini-2025-04-14_retail_base_gpt-4.1-2025-04-14_4trials.json": "gpt-4.1-mini",
  "o4-mini-2025-04-16_retail_default_gpt-4.1-2025-04-14_4trials.json": "o4-mini",
};

type RawCall = { id: string; name: string; arguments: Record<string, unknown> };
type RawMsg = {
  role: string;
  content: string | null;
  tool_calls: RawCall[] | null;
  id?: string;
  error?: boolean;
};

const readJson = <T>(p: string): T => JSON.parse(fs.readFileSync(p, "utf8")) as T;
const writeJson = (p: string, v: unknown) => {
  fs.mkdirSync(path.dirname(p), { recursive: true });
  fs.writeFileSync(p, JSON.stringify(v));
};

function compactMessages(raw: RawMsg[]): Message[] {
  const out: Message[] = [];
  for (const m of raw) {
    if (m.role === "assistant") {
      out.push({
        role: "assistant",
        content: m.content,
        calls: (m.tool_calls ?? []).map((c) => ({ id: c.id, name: c.name, args: c.arguments })),
      });
    } else if (m.role === "user") {
      out.push({ role: "user", content: m.content ?? "" });
    } else if (m.role === "tool") {
      out.push({ role: "tool", callId: m.id ?? "", content: m.content ?? "", error: Boolean(m.error) });
    }
  }
  return out;
}

/** Read the checked-out commit from .git without running git inside the vendored repo. */
function readCommit(repo: string): string {
  try {
    const head = fs.readFileSync(path.join(repo, ".git/HEAD"), "utf8").trim();
    if (!head.startsWith("ref:")) return head;
    return fs.readFileSync(path.join(repo, ".git", head.slice(5).trim()), "utf8").trim();
  } catch {
    return "unknown";
  }
}

function main() {
  fs.rmSync(OUT, { recursive: true, force: true });

  const db = readJson(path.join(DOMAIN, "db.json"));
  writeJson(path.join(OUT, "db.json"), db);

  const split = readJson<{ train: string[]; test: string[] }>(path.join(DOMAIN, "split_tasks.json"));
  const splitOf = (id: string): "train" | "test" => (split.test.includes(id) ? "test" : "train");

  const rawTasks = readJson<any[]>(path.join(DOMAIN, "tasks.json"));
  const gold: GoldTask[] = rawTasks.map((t) => ({
    id: String(t.id),
    split: splitOf(String(t.id)),
    reasonForCall: t.user_scenario.instructions.reason_for_call ?? "",
    knownInfo: t.user_scenario.instructions.known_info ?? "",
    actions: t.evaluation_criteria.actions.map((a: any) => ({ name: a.name, args: a.arguments })),
  }));
  writeJson(path.join(OUT, "gold.json"), gold);

  const drift = new Set<string>();
  const goldCanon = (actions: { name: string; args: Record<string, unknown> }[]) =>
    actions.filter((a) => isWriteTool(a.name)).map((a) => canon(a.name, a.args)).sort().join("|");
  const currentGold = new Map(gold.map((t) => [t.id, goldCanon(t.actions)]));

  const index: IndexEntry[] = [];
  let successfulWrites = 0;
  let erroredWrites = 0;

  for (const [file, model] of Object.entries(MODELS)) {
    const d = readJson<{ simulations: any[]; tasks: any[] }>(path.join(RESULTS, file));
    for (const t of d.tasks) {
      const embedded = goldCanon(t.evaluation_criteria.actions.map((a: any) => ({ name: a.name, args: a.arguments })));
      if (embedded !== currentGold.get(String(t.id))) drift.add(String(t.id));
    }
    for (const s of d.simulations) {
      const messages = compactMessages(s.messages);
      const results = new Map<string, boolean>();
      for (const m of messages) if (m.role === "tool") results.set(m.callId, m.error);

      const writes: WriteRef[] = [];
      messages.forEach((m, i) => {
        if (m.role !== "assistant") return;
        for (const c of m.calls) {
          if (!isWriteTool(c.name)) continue;
          const errored = results.get(c.id) ?? false;
          writes.push({ msg: i, callId: c.id, tool: c.name, errored });
          if (errored) erroredWrites++;
          else successfulWrites++;
        }
      });

      const taskId = String(s.task_id);
      const id = `${model}__${taskId}__${s.trial}`;
      const traj: Trajectory = {
        id,
        model,
        taskId,
        trial: s.trial,
        reward: s.reward_info?.reward ?? 0,
        messages,
      };
      writeJson(path.join(OUT, "traj", `${id}.json`), traj);
      index.push({
        id,
        model,
        taskId,
        trial: s.trial,
        split: splitOf(taskId),
        reward: traj.reward,
        writes,
      });
    }
  }

  writeJson(path.join(OUT, "index.json"), index);
  writeJson(path.join(OUT, "meta.json"), { tau2Commit: readCommit(TAU2), goldDriftTasks: [...drift].sort((a, b) => Number(a) - Number(b)) });

  const perModel: Record<string, number> = {};
  for (const e of index) perModel[e.model] = (perModel[e.model] ?? 0) + 1;
  console.log("sims per model", perModel, "total", index.length);
  console.log("successful writes", successfulWrites, "errored writes", erroredWrites);
  console.log("gold tasks", gold.length, "gold write actions", gold.reduce((n, t) => n + t.actions.filter((a) => isWriteTool(a.name)).length, 0));
}

main();
