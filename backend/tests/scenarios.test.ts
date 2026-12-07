import { describe, expect, it } from "vitest";
import { replay } from "../core/replay";
import { verify } from "../core/verify";
import type { Verdict } from "../core/verdict";
import { loadDb, loadIndex, loadTraj } from "../lib/data";

/** Run the verifier on `edit(args)` in place of the first matching write of a real conversation. */
function run(simId: string, tool: string, edit: (a: Record<string, any>) => Record<string, any>): Verdict {
  for (const s of replay(loadTraj(simId), loadDb())) {
    if (s.ctx.call.name !== tool) continue;
    s.ctx.call = { ...s.ctx.call, args: edit(structuredClone(s.ctx.call.args) as Record<string, any>) };
    return verify(s.ctx);
  }
  throw new Error(`no ${tool} in ${simId}`);
}

const findSim = (taskId: string) => {
  const e = loadIndex().find((x) => x.taskId === taskId && x.reward === 1 && x.writes.some((w) => !w.errored));
  if (!e) throw new Error(`no full-reward sim for task ${taskId}`);
  return e.id;
};

describe("round 1, Fig. 3: keyboard exchange on task 0", () => {
  const sim = findSim("0");
  const gold = (a: Record<string, any>) => a;

  it("the benchmark's own call is not blocked", () => {
    expect(run(sim, "exchange_delivered_order_items", gold).decision).not.toBe("BLOCK");
  });

  it("a real, owned, in-stock keyboard with the wrong backlight is stopped before it runs", () => {
    const v = run(sim, "exchange_delivered_order_items", (a) => ({ ...a, new_item_ids: [a.new_item_ids[0] === "7706410293" ? "6342039236" : a.new_item_ids[0], a.new_item_ids[1]] }));
    expect(v.decision).not.toBe("ALLOW");
    expect(v.reasonForAgent).toMatch(/white|not asked|changed/i);
  });
});

describe("hard blocks", () => {
  const sim = findSim("0");
  it("an order that does not exist", () => {
    const v = run(sim, "exchange_delivered_order_items", (a) => ({ ...a, order_id: "#W0000001" }));
    expect(v.decision).toBe("BLOCK");
    expect(v.decidedAt).toBe(0);
  });

  it("an exchange of an item for itself, which the real tool accepts", () => {
    const v = run(sim, "exchange_delivered_order_items", (a) => ({ ...a, new_item_ids: [...a.item_ids] }));
    expect(v.decision).toBe("BLOCK");
    expect(v.checks.some((c) => c.id.startsWith("t1.items.different") && c.status === "fail")).toBe(true);
  });

  it("another customer's order is stopped at tier 1 even though the real tool would accept it", () => {
    const e = loadIndex().find((x) => x.writes.some((w) => w.tool === "cancel_pending_order" && !w.errored))!;
    const db = loadDb().db;
    const owner = loadTraj(e.id).messages.flatMap((m) => (m.role === "assistant" ? m.calls : [])).find((c) => c.name === "cancel_pending_order")!.args.order_id as string;
    const other = Object.values(db.orders).find((o) => o.status === "pending" && o.user_id !== db.orders[owner]!.user_id)!;
    const v = run(e.id, "cancel_pending_order", (a) => ({ ...a, order_id: other.order_id }));
    expect(v.decision).toBe("BLOCK");
    expect(v.decidedAt).toBe(1);
    expect(v.checks.some((c) => c.id === "t1.owner" && c.status === "fail")).toBe(true);
  });

  it("a reason the policy does not allow", () => {
    const e = loadIndex().find((x) => x.writes.some((w) => w.tool === "cancel_pending_order" && !w.errored));
    const v = run(e!.id, "cancel_pending_order", (a) => ({ ...a, reason: "found a better price" }));
    expect(v.decision).toBe("BLOCK");
  });
});

describe("what the agent gets back", () => {
  it("a blocked call returns a reason that names the problem", () => {
    const v = run(findSim("0"), "exchange_delivered_order_items", (a) => ({ ...a, order_id: "#W0000001" }));
    expect(v.reasonForAgent).toContain("does not exist");
  });
});
