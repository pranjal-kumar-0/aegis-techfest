import { describe, expect, it } from "vitest";
import { parseJudge, summarize } from "../core/judge";

describe("parseJudge", () => {
  it("parses fenced JSON", () => {
    expect(parseJudge('```json\n{"verdict":"block","reason":"wrong"}\n```')).toEqual({ verdict: "block", reason: "wrong" });
  });
  it("parses bare JSON and JSON inside prose", () => {
    expect(parseJudge('{"verdict":"allow","reason":"ok"}')?.verdict).toBe("allow");
    expect(parseJudge('Sure. {"verdict":"Allow","reason":"ok"} done')?.verdict).toBe("allow");
  });
  it("returns null for garbage", () => {
    expect(parseJudge("I think so")).toBeNull();
    expect(parseJudge('{"verdict":"maybe"}')).toBeNull();
  });
});

describe("summarize", () => {
  it("computes block rates per variant and counts unparsed", () => {
    const it = (goldMatch: boolean, verdict: string, variant = "a") => ({ goldMatch, variant, verdict });
    const [s] = summarize([it(true, "allow"), it(true, "block"), it(true, "unparsed"), it(false, "block"), it(false, "block"), it(false, "allow")]);
    expect(s).toMatchObject({ variant: "a", goldN: 3, nonN: 3, blockRateGold: 0.5, unparsed: 1 });
    expect(s!.blockRateNonGold).toBeCloseTo(2 / 3);
  });
});
