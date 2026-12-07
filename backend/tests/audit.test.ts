import { describe, expect, it } from "vitest";
import type { Label } from "../core/audit";
import { cohenKappa } from "../core/kappa";
import { resolvedLabels } from "../core/resolve";

const L = (unitId: string, labeller: string, label: Label["label"], at: string, adjudicated?: boolean): Label => ({
  unitId, labeller, label, rationale: "", at, ...(adjudicated ? { adjudicated } : {}),
});

describe("cohenKappa", () => {
  it("matches a hand computed example", () => {
    // 10 items: both yes 4, both no 3, A yes B no 2, A no B yes 1.
    // po = 0.7, A yes 0.6, B yes 0.5, pe = 0.6*0.5 + 0.4*0.5 = 0.5, kappa = 0.4
    const a = ["y", "y", "y", "y", "y", "y", "n", "n", "n", "n"];
    const b = ["y", "y", "y", "y", "n", "n", "n", "n", "n", "y"];
    expect(cohenKappa(a, b)).toBeCloseTo(0.4, 10);
  });
  it("is 1 for identical raters and null for empty input", () => {
    expect(cohenKappa(["a", "b", "a"], ["a", "b", "a"])).toBe(1);
    expect(cohenKappa([], [])).toBeNull();
  });
});

describe("resolvedLabels", () => {
  it("takes the plurality, leaves ties open, lets an adjudicated label win", () => {
    const lines = [
      L("u1", "a", "OK_EQUIVALENT", "2026-01-01T00:00:00Z"),
      L("u1", "b", "OK_EQUIVALENT", "2026-01-01T00:00:01Z"),
      L("u1", "c", "UNCLEAR", "2026-01-01T00:00:02Z"),
      L("u2", "a", "USER_DRIVEN", "2026-01-01T00:00:00Z"),
      L("u2", "b", "INTENT_ERROR", "2026-01-01T00:00:01Z"),
      L("u3", "a", "USER_DRIVEN", "2026-01-01T00:00:00Z"),
      L("u3", "b", "INTENT_ERROR", "2026-01-01T00:00:01Z"),
      L("u3", "c", "GOLD_ERROR", "2026-01-01T00:00:02Z", true),
    ];
    const r = resolvedLabels(lines);
    expect(r.get("u1")).toBe("OK_EQUIVALENT");
    expect(r.has("u2")).toBe(false);
    expect(r.get("u3")).toBe("GOLD_ERROR");
  });
  it("uses a labeller's latest label", () => {
    const r = resolvedLabels([L("u", "a", "UNCLEAR", "2026-01-01T00:00:00Z"), L("u", "a", "USER_DRIVEN", "2026-01-02T00:00:00Z")]);
    expect(r.get("u")).toBe("USER_DRIVEN");
  });
});
