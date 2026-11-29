import type { Ctx } from "./context";
import type { DbIndex } from "./db";
import { expandCall, type Expanded } from "./expand";
import { Ledger } from "./ledger";
import { sessionUserFrom } from "./session";
import { StateView } from "./state";
import { isWriteTool, type Db, type Message, type ToolCall, type WriteTool } from "./types";
import { verify } from "./verify";
import type { Profile, Verdict } from "./verdict";

/** Read-only tools of the tau2 retail domain. They are never checked. */
export const READ_TOOLS = [
  "find_user_id_by_email",
  "find_user_id_by_name_zip",
  "get_order_details",
  "get_product_details",
  "get_user_details",
  "list_all_product_types",
  "calculate",
  "transfer_to_human_agents",
] as const;

const isReadTool = (name: string): boolean => (READ_TOOLS as readonly string[]).includes(name);

/**
 * "reference": base is the initial database, accepted writes in `messages` are replayed on top.
 * "records": base is the current state as given, nothing is replayed.
 */
export type StateSource = { kind: "reference" | "records"; base: DbIndex };

export type CheckInput = {
  /** conversation before the call */
  messages: Message[];
  call: ToolCall;
  state: StateSource;
  /** authenticated user; wins over the one found in the conversation */
  userId?: string;
  profile: Profile;
};

export type CheckOutput = {
  kind: "write" | "read" | "unknown";
  verdict: Verdict | null;
  resolved: Expanded[];
  sessionUser: string | null;
};

/** Extension point: fetch records from the caller's own database. Documented, not implemented here. */
export interface RecordAdapter {
  load(ids: { orders: string[]; users: string[]; items: string[] }): Promise<Partial<Db>>;
}

/** The single entry point for checking one call. Pure: no fs, no network. */
export function checkCall(input: CheckInput): CheckOutput {
  const { messages, call, state: source, profile } = input;

  const calls = new Map<string, ToolCall>();
  const results = new Map<string, Extract<Message, { role: "tool" }>>();
  const ledger = new Ledger();
  messages.forEach((m, i) => {
    if (m.role === "assistant") for (const c of m.calls) calls.set(c.id, c);
    else if (m.role === "tool") results.set(m.callId, m);
    ledger.add(i, m);
  });

  const sessionUser = input.userId ?? sessionUserFrom(messages, calls);

  if (!isWriteTool(call.name)) {
    return { kind: isReadTool(call.name) ? "read" : "unknown", verdict: null, resolved: [], sessionUser: sessionUser ?? null };
  }

  const state = new StateView(source.base);
  const priorWrites: ToolCall[] = [];
  for (const m of messages) {
    if (m.role !== "assistant") continue;
    for (const c of m.calls) {
      if (!isWriteTool(c.name)) continue;
      const res = results.get(c.id);
      if (!res || res.error) continue;
      priorWrites.push(c);
      if (source.kind === "reference") state.applyWrite(c, res.content);
    }
  }

  const ctx: Ctx = {
    call: { ...call, name: call.name as WriteTool },
    state,
    ledger,
    messages,
    sessionUser,
    priorWrites,
    profile,
  };
  const verdict = verify(ctx);
  return { kind: "write", verdict, resolved: expandCall(state, call, sessionUser), sessionUser: sessionUser ?? null };
}
