import fs from "node:fs";
import path from "node:path";
import { checkReads } from "../../core/readcheck";
import type { Findings, Latency } from "../../core/results";
import { quantile } from "../../core/stats";
import { loadDb, loadIndex, loadTraj } from "../../lib/data";
import { collect, type Rec } from "./records";

export function evalFindings(all: Rec[]): Findings {
  const meta = JSON.parse(fs.readFileSync(path.resolve(process.cwd(), "data/compact/meta.json"), "utf8")) as { goldDriftTasks: string[] };
  const base = loadDb();
  let reads = 0, mismatches = 0;
  for (const e of loadIndex()) {
    const r = checkReads(loadTraj(e.id), base);
    reads += r.reads;
    mismatches += r.mismatches.length;
  }
  const errored = all.filter((r) => !r.accepted);
  return {
    identityExchanges: all.filter((r) => r.accepted && r.fired.includes("t1.items.different.exchange_delivered_order_items")).length,
    policyOrderCalls: all.filter((r) => r.accepted && (r.fired.includes("t1.status.address") || r.fired.includes("t1.status.payment"))).length,
    goldDriftTasks: meta.goldDriftTasks,
    toolRejectionsReproduced: { reproduced: errored.filter((r) => r.decision === "BLOCK").length, total: errored.length },
    stateReplay: { reads, mismatches },
  };
}

/** verify() wall time per call, over three independent full passes. */
export function evalLatency(first: Rec[]): Latency {
  const micros = first.map((r) => r.micros);
  for (let i = 0; i < 2; i++) micros.push(...collect().map((r) => r.micros));
  return { p50Us: quantile(micros, 0.5), p95Us: quantile(micros, 0.95), p99Us: quantile(micros, 0.99), n: micros.length };
}
