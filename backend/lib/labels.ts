import fs from "node:fs";
import path from "node:path";
import type { AuditUnit, Label } from "../core/audit";
import { dataDir } from "./data";

const DIR = path.join(dataDir(), "labels");
const UNITS = path.join(DIR, "units.json");
const LABELS = path.join(DIR, "audit.jsonl");

export const loadUnits = (): AuditUnit[] => (fs.existsSync(UNITS) ? JSON.parse(fs.readFileSync(UNITS, "utf8")) : []);

export function saveUnits(units: AuditUnit[]) {
  fs.mkdirSync(DIR, { recursive: true });
  fs.writeFileSync(UNITS, JSON.stringify(units, null, 1) + "\n");
}

export function readLabels(): Label[] {
  if (!fs.existsSync(LABELS)) return [];
  return fs
    .readFileSync(LABELS, "utf8")
    .split("\n")
    .filter((l) => l.trim())
    .map((l) => JSON.parse(l) as Label);
}

export function appendLabel(l: Label) {
  fs.mkdirSync(DIR, { recursive: true });
  fs.appendFileSync(LABELS, JSON.stringify(l) + "\n");
}
