import { existsSync, readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import type { ResultsFile } from "../backend/core/results";
import type { RealFailuresFile } from "../backend/core/realFailures";
import type { CleanFile } from "../backend/core/cleanTasks";
import type { CoverageSummary } from "../backend/core/policy/coverage";
import { loadStudio } from "../backend/lib/policy";

const here = dirname(fileURLToPath(import.meta.url));
export const REAL_PATH = resolve(here, "../backend/data/results/results.json");
export const REAL_FAILURES_PATH = resolve(here, "../backend/data/results/real-failures.json");
export const REAL_CLEAN_PATH = resolve(here, "../backend/data/results/real-failures-clean.json");
export const SAMPLE_PATH = resolve(here, "fixtures/results.sample.json");

export function loadResults(sample: boolean): ResultsFile {
  const p = sample ? SAMPLE_PATH : REAL_PATH;
  if (!existsSync(p)) {
    throw new Error(
      sample
        ? `Sample fixture missing: ${p}`
        : `Refusing to build: ${REAL_PATH} does not exist. Run \`npm run eval\` first, or pass --sample.`,
    );
  }
  return JSON.parse(readFileSync(p, "utf8")) as ResultsFile;
}

export function loadRealFailures(): RealFailuresFile {
  if (!existsSync(REAL_FAILURES_PATH)) {
    throw new Error(`Refusing to build: ${REAL_FAILURES_PATH} does not exist. Run \`npm run eval:real\` first.`);
  }
  return JSON.parse(readFileSync(REAL_FAILURES_PATH, "utf8")) as RealFailuresFile;
}

export function loadRealFailuresClean(): CleanFile {
  if (!existsSync(REAL_CLEAN_PATH)) {
    throw new Error(`Refusing to build: ${REAL_CLEAN_PATH} does not exist. Run \`npm run eval:clean\` first.`);
  }
  return JSON.parse(readFileSync(REAL_CLEAN_PATH, "utf8")) as CleanFile;
}

/** Clause counts of the policy studio, computed from backend/data/policy with no model call. */
export function loadPolicySummary(): CoverageSummary {
  return loadStudio().summary;
}

/** Every numeric leaf and every array length in the results file. */
function collect(v: unknown, out: Set<number>): void {
  if (typeof v === "number") out.add(v);
  else if (Array.isArray(v)) {
    out.add(v.length);
    v.forEach((x) => collect(x, out));
  } else if (v && typeof v === "object") Object.values(v).forEach((x) => collect(x, out));
}

const NUM_TOKEN = /\d[\d,]*(?:\.\d+)?/g;
/** Static labels that legitimately contain digits. */
const STATIC_DIGITS = /\bT[0-3]\b|\bp(?:50|95|99)\b|Problem 9|arXiv \d{4}\.\d{5}|\btau2\b|95% interval|\b74-task\b|\b40-task\b/g;

export class Registry {
  private nums: { raw: number; text: string }[] = [];
  private texts: string[] = [];
  constructor(private results: ResultsFile, private real: RealFailuresFile, private clean: CleanFile, private policy?: CoverageSummary) {}

  private reg(raw: number, text: string): string {
    this.nums.push({ raw, text });
    return text;
  }
  /** integer or count with thousands separators */
  n(raw: number): string {
    return this.reg(raw, raw.toLocaleString("en-US", { maximumFractionDigits: 2 }));
  }
  /** fraction in [0,1] shown as a percent */
  pct(raw: number): string {
    return this.reg(raw, `${(raw * 100).toFixed(1)}%`);
  }
  /** microseconds */
  us(raw: number): string {
    return this.reg(raw, raw.toLocaleString("en-US", { maximumFractionDigits: 1 }));
  }
  /** a raw value used for a chart (no text printed) */
  raw(raw: number): number {
    this.nums.push({ raw, text: "" });
    return raw;
  }
  text(t: string): void {
    this.texts.push(t);
  }

  verify(): void {
    const leaves = new Set<number>();
    collect(this.results, leaves);
    collect(this.real, leaves);
    collect(this.clean, leaves);
    if (this.policy) collect(this.policy, leaves);
    const errors: string[] = [];
    for (const { raw, text } of this.nums) {
      if (!leaves.has(raw)) errors.push(`number ${raw} (printed "${text}") is not in results.json, real-failures.json, real-failures-clean.json or the policy summary`);
    }
    const printed = new Set(this.nums.flatMap((x) => x.text.match(NUM_TOKEN) ?? []));
    for (const t of this.texts) {
      if (/[\u2013\u2014]/.test(t)) errors.push(`dash character in text: "${t.replace(/[\u2013\u2014]/g, "?")}"`);
      const stripped = t.replace(STATIC_DIGITS, " ");
      for (const tok of stripped.match(NUM_TOKEN) ?? []) {
        if (!printed.has(tok)) errors.push(`unregistered number "${tok}" in text "${t}"`);
      }
    }
    if (errors.length) throw new Error(`Number assertions failed:\n  ${errors.join("\n  ")}`);
  }
}
