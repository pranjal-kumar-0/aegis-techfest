import type { DbIndex } from "./db";
import type { Ctx } from "./context";
import { Ledger } from "./ledger";
import { StateView } from "./state";
import { isWriteTool, type Message, type ToolCall, type Trajectory, type WriteTool } from "./types";
import type { FrameRequest } from "./frame/llm";
import type { Profile } from "./verdict";
import { sessionUserFrom } from "./session";

export type ReplayStep = {
  /** index of the assistant message holding the call */
  msg: number;
  ctx: Ctx;
  /** the real tool accepted this call */
  accepted: boolean;
  /** raw tool result content */
  result: string | undefined;
};

/**
 * Walk a recorded conversation and yield, for every write call, the exact context the
 * verifier would have seen. State advances only when the real tool accepted the call.
 * The yielded ctx is live: use it before asking for the next step.
 */
export type FrameLookup = (userTexts: string[]) => FrameRequest[] | null;

export function* replay(traj: Trajectory, base: DbIndex, profile: Profile = "strict", frameFor?: FrameLookup): Generator<ReplayStep> {
  const state = new StateView(base);
  const ledger = new Ledger();
  const results = new Map<string, Extract<Message, { role: "tool" }>>();
  for (const m of traj.messages) if (m.role === "tool") results.set(m.callId, m);

  const calls = new Map<string, ToolCall>();
  const priorWrites: ToolCall[] = [];
  let sessionUser: string | undefined;

  for (let i = 0; i < traj.messages.length; i++) {
    const m = traj.messages[i]!;
    if (m.role === "assistant") {
      for (const c of m.calls) {
        calls.set(c.id, c);
        if (!isWriteTool(c.name)) continue;
        const res = results.get(c.id);
        const accepted = res !== undefined && !res.error;
        const ctx: Ctx = {
          call: { ...c, name: c.name as WriteTool },
          state,
          ledger,
          messages: traj.messages.slice(0, i),
          sessionUser,
          priorWrites,
          profile,
        };
        if (frameFor) ctx.frame = frameFor(traj.messages.slice(0, i).flatMap((x) => (x.role === "user" ? [x.content] : [])));
        yield { msg: i, ctx, accepted, result: res?.content };
        if (accepted && res) {
          state.applyWrite(c, res.content);
          priorWrites.push(c);
        }
      }
    } else if (m.role === "tool" && !sessionUser) {
      sessionUser = sessionUserFrom([m], calls);
    }
    ledger.add(i, m);
  }
}
