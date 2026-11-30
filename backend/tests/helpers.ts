import { replay } from "../core/replay";
import type { Ctx } from "../core/context";
import { loadDb, loadIndex, loadTraj } from "../lib/data";

/** The first write of a real conversation, with the customer's words and call arguments replaced. */
export function withCall(tool: string, text: string, edit: (a: Record<string, any>) => Record<string, any> = (a) => a): Ctx {
  const e = loadIndex().find((x) => x.writes.some((w) => w.tool === tool && !w.errored))!;
  for (const s of replay(loadTraj(e.id), loadDb())) {
    if (s.ctx.call.name !== tool) continue;
    return { ...s.ctx, call: { ...s.ctx.call, args: edit(structuredClone(s.ctx.call.args) as Record<string, any>) }, messages: [{ role: "user", content: text }], intent: undefined, frame: undefined };
  }
  throw new Error("no such write");
}

