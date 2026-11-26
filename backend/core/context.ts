import type { Intent } from "./frame/intent";
import type { FrameRequest } from "./frame/llm";
import type { Ledger } from "./ledger";
import type { Profile } from "./verdict";
import type { StateView } from "./state";
import type { Message, ToolCall, WriteTool } from "./types";

/** Everything a check may look at. Built from the conversation prefix before the call. */
export type Ctx = {
  call: ToolCall & { name: WriteTool };
  state: StateView;
  ledger: Ledger;
  /** messages strictly before the assistant message holding the call */
  messages: Message[];
  /** user id from the first successful authentication in this conversation */
  sessionUser: string | undefined;
  /** successful write calls earlier in the conversation */
  priorWrites: ToolCall[];
  /** intent frame; computed from the user's words by tier 2 when absent */
  intent?: Intent;
  /** language-model requests grounded in the user's words, supplied by the caller from the cache */
  frame?: FrameRequest[] | null;
  profile: Profile;
};
