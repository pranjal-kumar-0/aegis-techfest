import type { DbIndex } from "./db";
import { StateView } from "./state";
import { isWriteTool, type ToolCall, type Trajectory } from "./types";

const dropNulls = (v: any): any =>
  Array.isArray(v)
    ? v.map(dropNulls)
    : v && typeof v === "object"
      ? Object.fromEntries(Object.entries(v).filter(([, x]) => x !== null).map(([k, x]) => [k, dropNulls(x)]))
      : v;

/** Replay writes and compare every recorded order and user read to the replayed state. */
export function checkReads(traj: Trajectory, base: DbIndex): { reads: number; mismatches: string[] } {
  const st = new StateView(base);
  const calls = new Map<string, ToolCall>();
  let reads = 0;
  const mismatches: string[] = [];
  for (const m of traj.messages) {
    if (m.role === "assistant") for (const c of m.calls) calls.set(c.id, c);
    if (m.role !== "tool" || m.error) continue;
    const c = calls.get(m.callId);
    if (!c) continue;
    if (isWriteTool(c.name)) st.applyWrite(c, m.content);
    else if (c.name === "get_order_details" || c.name === "get_user_details") {
      reads++;
      const got = c.name === "get_order_details" ? st.getOrder(String(c.args.order_id)) : st.getUser(String(c.args.user_id));
      if (JSON.stringify(dropNulls(got)) !== JSON.stringify(dropNulls(JSON.parse(m.content)))) mismatches.push(`${traj.id} ${c.name}`);
    }
  }
  return { reads, mismatches };
}
