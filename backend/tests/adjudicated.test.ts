import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import type { AdjudicatedFile } from "../core/adjudicated";

const root = path.resolve(import.meta.dirname, "../data");
const adj = JSON.parse(fs.readFileSync(path.join(root, "results/adjudicated.json"), "utf8")) as AdjudicatedFile;
const real = JSON.parse(fs.readFileSync(path.join(root, "results/real-failures.json"), "utf8")) as { summary: { wrong: { n: number }; passing: number } };
const DIR = path.join(root, "labels/adjudication");
const LABELS = ["REAL_ERROR", "SIM_ERROR", "ACCEPTABLE", "UNCLEAR"];

describe("hand adjudicated real failures", () => {
  it("labels every wrong-write run the replay finds", () => {
    expect(adj.meta.missingLabels).toBe(0);
    expect(adj.W.all.runs).toBe(real.summary.wrong.n);
    const sum = Object.values(adj.W.all.classes).reduce((a, b) => a + b, 0);
    expect(sum).toBe(adj.W.all.runs);
    expect(adj.W.train.runs + adj.W.test.runs).toBe(adj.W.all.runs);
  });

  it("uses only the allowed label values", () => {
    for (const f of fs.readdirSync(path.join(DIR, "labels"))) {
      for (const line of fs.readFileSync(path.join(DIR, "labels", f), "utf8").split("\n").filter(Boolean)) {
        const l = JSON.parse(line) as { case: string; label?: string; pause?: string };
        if (l.case.startsWith("W")) expect(LABELS).toContain(l.label);
        else expect(["NEEDED", "NOT_NEEDED"]).toContain(l.pause);
      }
    }
  });

  it("keeps Aegis decisions out of the case files reviewers read", () => {
    for (const f of fs.readdirSync(path.join(DIR, "cases")).slice(0, 50)) {
      const text = fs.readFileSync(path.join(DIR, "cases", f), "utf8");
      expect(text).not.toMatch(/\b(ALLOW|BLOCK)\b|"decision"|rulesFired/);
    }
  });

  it("scales the passing-run sample to the same base as eval:real", () => {
    expect(adj.P.allPassing).toBe(real.summary.passing);
    const c = adj.P.flagBreakdown.counts;
    expect(c.policy + c.needed + c.unneeded).toBe(adj.P.sample.flaggedRuns);
  });
});
