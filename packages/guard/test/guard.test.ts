import { describe, expect, it } from "vitest";
import { AegisError, type Aegis } from "../src/client";
import { CLOSED_REFUSAL, guard } from "../src/guard";
import type { CheckResult } from "../src/types";

const result = (decision: CheckResult["decision"], reason: string | null = null): CheckResult => ({
  id: "chk_1", decision, reason, call: { name: "t", kind: "write" }, decidedAt: 1, tiers: [], checks: [], resolved: [],
  sessionUser: null, profile: "strict", latencyMs: 1, checkMicros: 1, version: { api: "v1", engine: "0", dataset: null },
});
const fixed = (r: CheckResult): Aegis => ({ check: async () => r });
const failing = (e: AegisError): Aegis => ({ check: async () => { throw e; } });
const ctx = { messages: [] };

function handlers() {
  const calls: unknown[] = [];
  return { calls, h: { cancel: (a: { id: string }) => { calls.push(a); return "done"; } } };
}

describe("guard", () => {
  it("BLOCK returns the reason and never calls the handler", async () => {
    const { calls, h } = handlers();
    const g = guard(fixed(result("BLOCK", "Aegis blocked this call.")), h);
    expect(await g.cancel({ id: "1" }, ctx)).toBe("Aegis blocked this call.");
    expect(calls).toHaveLength(0);
  });

  it("ALLOW calls the handler", async () => {
    const { calls, h } = handlers();
    const seen: string[] = [];
    const g = guard(fixed(result("ALLOW")), h, { onVerdict: (n, r) => seen.push(`${n}:${r.decision}`) });
    expect(await g.cancel({ id: "1" }, ctx)).toBe("done");
    expect(calls).toHaveLength(1);
    expect(seen).toEqual(["cancel:ALLOW"]);
  });

  it("ASK returns the reason, or runs with onAsk execute", async () => {
    const a = handlers();
    expect(await guard(fixed(result("ASK", "Confirm first.")), a.h).cancel({ id: "1" }, ctx)).toBe("Confirm first.");
    expect(a.calls).toHaveLength(0);
    const b = handlers();
    expect(await guard(fixed(result("ASK", "Confirm first.")), b.h, { onAsk: "execute" }).cancel({ id: "1" }, ctx)).toBe("done");
  });

  it("failMode closed refuses on network errors and 5xx, open runs the tool", async () => {
    const closed = handlers();
    expect(await guard(failing(new AegisError("network", "down", 0)), closed.h).cancel({ id: "1" }, ctx)).toBe(CLOSED_REFUSAL);
    expect(await guard(failing(new AegisError("internal", "boom", 500)), closed.h).cancel({ id: "1" }, ctx)).toBe(CLOSED_REFUSAL);
    expect(closed.calls).toHaveLength(0);
    const open = handlers();
    expect(await guard(failing(new AegisError("timeout", "slow", 0)), open.h, { failMode: "open" }).cancel({ id: "1" }, ctx)).toBe("done");
    expect(open.calls).toHaveLength(1);
  });

  it("rethrows client errors such as 401", async () => {
    const { h } = handlers();
    await expect(guard(failing(new AegisError("unauthorized", "no", 401)), h).cancel({ id: "1" }, ctx)).rejects.toMatchObject({ code: "unauthorized" });
  });

  it("only skips the check for other tools", async () => {
    const calls: string[] = [];
    const g = guard(failing(new AegisError("network", "down", 0)), { a: (_x: unknown) => { calls.push("a"); return 1; }, b: (_x: unknown) => { calls.push("b"); return 2; } }, { only: ["a"] });
    expect(await g.b({}, ctx)).toBe(2);
    expect(await g.a({}, ctx)).toBe(CLOSED_REFUSAL);
    expect(calls).toEqual(["b"]);
  });
});
