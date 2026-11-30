import { describe, expect, it } from "vitest";
import { Ledger } from "../core/ledger";
import { checkReads } from "../core/readcheck";
import { loadDb, loadIndex, loadTraj } from "../lib/data";

describe("state replay is exact", () => {
  it("every get_order_details / get_user_details read equals the replayed state", () => {
    const base = loadDb();
    let reads = 0;
    const bad: string[] = [];
    for (const e of loadIndex()) {
      const r = checkReads(loadTraj(e.id), base);
      reads += r.reads;
      bad.push(...r.mismatches);
    }
    console.log({ reads, mismatches: bad.length, sample: bad.slice(0, 5) });
    expect(bad.length).toBe(0);
  });

  it("ledger finds an id that a tool returned", () => {
    const l = new Ledger();
    l.add(3, { role: "tool", callId: "x", content: JSON.stringify({ order_id: "#W1234567" }), error: false });
    expect(l.find("#W1234567")?.role).toBe("tool");
    expect(l.find("#W7654321")).toBeUndefined();
  });
});
