import fs from "node:fs";
import path from "node:path";
import type { ResultsFile } from "../core/results";
import { dataDir } from "./data";

export function loadResults(): ResultsFile | null {
  const p = path.join(dataDir(), "results/results.json");
  return fs.existsSync(p) ? (JSON.parse(fs.readFileSync(p, "utf8")) as ResultsFile) : null;
}

export function loadRealFailures(file: "real-failures.json" | "real-failures-sample.json" | "real-failures-clean.json" | "adjudicated.json" | "reader-compare.json"): unknown | null {
  const p = path.join(dataDir(), "results", file);
  return fs.existsSync(p) ? JSON.parse(fs.readFileSync(p, "utf8")) : null;
}
