import type { Order, Product, User } from "../../../backend/core/types";

export type { Order, Product, User };

export type Decision = "ALLOW" | "ASK" | "BLOCK";
export type Profile = "strict" | "benchmark";
export type CheckStatus = "pass" | "warn" | "ask" | "fail" | "skip";

export type AegisToolCall = { id?: string; name: string; args: Record<string, unknown> };

export type AegisMessage =
  | { role: "user"; content: string }
  | { role: "assistant"; content?: string | null; toolCalls?: { id: string; name: string; args: Record<string, unknown> }[] }
  | { role: "tool"; toolCallId: string; content: string; error?: boolean };

export type Records = {
  users?: Record<string, User>;
  orders?: Record<string, Order>;
  products?: Record<string, Product>;
};

/** Where the checker reads database records from. Default: { source: "records" }. */
export type StateInput =
  | { source: "reference"; dataset?: "tau2-retail" }
  | { source: "records"; records?: Records; fromTranscript?: boolean };

export type CheckRequest = {
  /** conversation before the call; an assistant message that carries call.id at the end is dropped */
  messages: AegisMessage[];
  call: AegisToolCall;
  /** authenticated user of this conversation; if absent, taken from find_user_id_* tool results */
  userId?: string;
  state?: StateInput;
  profile?: Profile; // default "strict"
  domain?: "retail"; // reserved, only value today
};

export type CheckResult = {
  id: string;                          // "chk_" + request id
  decision: Decision;
  /** written for the agent: return it as the tool result and let the agent retry; null on ALLOW */
  reason: string | null;
  call: { name: string; kind: "write" | "read" | "unknown" };
  decidedAt: 0 | 1 | 2 | null;         // null when the call was not checked (read or unknown tool)
  tiers: { tier: 0 | 1 | 2; label: string; outcome: "pass" | "ask" | "fail" | "not_run" }[];
  checks: { id: string; tier: 0 | 1 | 2; status: CheckStatus; label: string; message: string; policy?: string; evidence?: Record<string, unknown> }[];
  /** database attributes of every id in the call, as the checker saw them */
  resolved: { id: string; kind: "order" | "order_item" | "new_item" | "payment_method" | "user_address"; data: Record<string, unknown> }[];
  sessionUser: string | null;
  profile: Profile;
  latencyMs: number;                   // server time for this request
  checkMicros: number;                 // verify() time only
  version: { api: "v1"; engine: string; dataset: string | null }; // dataset e.g. "tau2-retail@d9222900"
};

export type ApiErrorCode =
  | "invalid_request" | "unauthorized" | "payload_too_large" | "rate_limited" | "not_found" | "internal";
export type ApiErrorBody = {
  error: { code: ApiErrorCode; message: string; issues?: { path: string; message: string }[] };
  requestId: string;
};
