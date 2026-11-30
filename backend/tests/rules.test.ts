import { describe, expect, it } from "vitest";
import { replay } from "../core/replay";
import { verify } from "../core/verify";
import { loadDb, loadGold, loadIndex, loadTraj } from "../lib/data";

type Row = { id: string; tool: string; accepted: boolean; decision: string; failed: string[]; warned: string[]; args: any };

function runAll(): Row[] {
  const base = loadDb();
  const rows: Row[] = [];
  for (const e of loadIndex()) {
    const t = loadTraj(e.id);
    for (const s of replay(t, base, "strict")) {
      const v = verify(s.ctx);
      rows.push({
        id: e.id,
        tool: s.ctx.call.name,
        accepted: s.accepted,
        decision: v.decision,
        failed: v.checks.filter((c) => c.status === "fail").map((c) => c.id),
        warned: v.checks.filter((c) => c.status === "warn").map((c) => c.id),
        args: s.ctx.call.args,
      });
    }
  }
  return rows;
}

describe("tiers 0 and 1 on real trajectories", () => {
  it("runs on every write and reports what fires", () => {
    const rows = runAll();
    const acc = rows.filter((r) => r.accepted);
    const err = rows.filter((r) => !r.accepted);
    const count = (rs: Row[], k: "failed" | "warned") => {
      const m: Record<string, number> = {};
      rs.forEach((r) => r[k].forEach((x) => (m[x] = (m[x] ?? 0) + 1)));
      return Object.entries(m).sort((a, b) => b[1] - a[1]);
    };
    console.log("writes", rows.length, "accepted", acc.length, "errored", err.length);
    console.log("accepted & BLOCK", acc.filter((r) => r.decision === "BLOCK").length, count(acc, "failed"));
    console.log("accepted & warn", count(acc, "warned"));
    console.log("errored & BLOCK", err.filter((r) => r.decision === "BLOCK").length, "of", err.length);
    console.log("errored but ALLOW (tool caught, we missed)", err.filter((r) => r.decision === "ALLOW").slice(0, 8).map((r) => `${r.id} ${r.tool}`));
    expect(rows.length).toBe(2920);
  });
});
