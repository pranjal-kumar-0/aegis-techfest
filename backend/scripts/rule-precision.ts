/**
 * Per-rule precision on the TRAIN split only. Runs every rule directly on every accepted write
 * (severity and short-circuiting do not matter here), counts fires on gold-matching writes
 * and on writes that differ from gold, and writes core/rules/tuning.json.
 * Precision = fires on non-gold / all fires. Rules with enough fires and precision below
 * --min-precision (default 0.2) are demoted to WARN (recorded, never asks).
 * Run: npx tsx scripts/rule-precision.ts [--min-precision 0.2] [--write]
 */
import fs from "node:fs";
import path from "node:path";
import { matchesGold } from "../core/gold";
import { replay } from "../core/replay";
import { RULES } from "../core/rules";
import { MIN_FIRES, demoted, type Tuning } from "../core/rules/tuning";
import { loadDb, loadGold, loadIndex, loadTraj } from "../lib/data";

const mp = process.argv.indexOf("--min-precision");
const MIN_PRECISION = mp > 0 ? Number(process.argv[mp + 1]) : 0.2;
const base = loadDb();
const gold = new Map(loadGold().map((t) => [t.id, t]));
const rows = new Map(RULES.map((r) => [r.id, { gold: 0, nonGold: 0 }]));
let nGold = 0, nNon = 0;

for (const e of loadIndex()) {
  if (e.split !== "train") continue;
  for (const s of replay(loadTraj(e.id), base, "strict")) {
    if (!s.accepted) continue;
    const g = matchesGold(s.ctx.call, gold.get(e.taskId));
    g ? nGold++ : nNon++;
    for (const r of RULES) {
      if (!r.tools.includes(s.ctx.call.name)) continue;
      let out;
      try { out = r.run(s.ctx); } catch { continue; }
      if (out && !out.ok) rows.get(r.id)![g ? "gold" : "nonGold"]++;
    }
  }
}

const baseRate = nNon / (nGold + nNon);
const tuning: Tuning = { split: "train", writes: nGold + nNon, baseRate: Math.round(baseRate * 1000) / 1000, minFires: MIN_FIRES, minPrecision: MIN_PRECISION, rules: {} };
for (const r of RULES) {
  const c = rows.get(r.id)!;
  const fires = c.gold + c.nonGold;
  const precision = fires ? c.nonGold / fires : null;
  tuning.rules[r.id] = { fires, onGold: c.gold, onNonGold: c.nonGold, precision: precision === null ? null : Math.round(precision * 1000) / 1000, severity: r.severity };
  if (demoted(tuning, r.id)) tuning.rules[r.id]!.severity = "WARN";
}
console.log(`train accepted writes ${tuning.writes}, non-gold base rate ${tuning.baseRate}`);
for (const [id, v] of Object.entries(tuning.rules)) {
  if (v.fires) console.log(id.padEnd(26), String(v.fires).padStart(4), "fires", String(v.onNonGold).padStart(4), "wrong", String(v.onGold).padStart(4), "gold", "precision", v.precision, v.severity !== RULES.find((r) => r.id === id)!.severity ? `-> ${v.severity}` : "");
}
if (process.argv.includes("--write")) {
  const file = path.resolve(import.meta.dirname, "../core/rules/tuning.json");
  fs.writeFileSync(file, JSON.stringify(tuning, null, 2) + "\n");
  console.log("wrote", file);
}
