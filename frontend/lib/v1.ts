/**
 * Aegis check API v1: contract types (copied verbatim from PROD_PLAN.md section 2) and a
 * browser client for POST /v1/check, which a Next route handler forwards to the backend.
 */
import type { Order, Product, User } from "@core/types";

export type { User, Order, Product };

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
  id: string; // "chk_" + request id
  decision: Decision;
  /** written for the agent: return it as the tool result and let the agent retry; null on ALLOW */
  reason: string | null;
  call: { name: string; kind: "write" | "read" | "unknown" };
  decidedAt: 0 | 1 | 2 | null; // null when the call was not checked (read or unknown tool)
  tiers: { tier: 0 | 1 | 2; label: string; outcome: "pass" | "ask" | "fail" | "not_run" }[];
  checks: { id: string; tier: 0 | 1 | 2; status: CheckStatus; label: string; message: string; policy?: string; evidence?: Record<string, unknown> }[];
  /** database attributes of every id in the call, as the checker saw them */
  resolved: { id: string; kind: "order" | "order_item" | "new_item" | "payment_method" | "user_address"; data: Record<string, unknown> }[];
  sessionUser: string | null;
  profile: Profile;
  latencyMs: number; // server time for this request
  checkMicros: number; // verify() time only
  version: { api: "v1"; engine: string; dataset: string | null }; // dataset e.g. "tau2-retail@d9222900"
};

export type ApiErrorCode = "invalid_request" | "unauthorized" | "payload_too_large" | "rate_limited" | "not_found" | "internal";
export type ApiErrorBody = {
  error: { code: ApiErrorCode; message: string; issues?: { path: string; message: string }[] };
  requestId: string;
};

export class ApiError extends Error {
  constructor(
    readonly status: number,
    message: string,
    readonly code?: ApiErrorCode,
    readonly requestId?: string,
  ) {
    super(message);
    this.name = "ApiError";
  }
}

const isErrorBody = (b: unknown): b is ApiErrorBody =>
  typeof b === "object" && b !== null && "error" in b && typeof (b as { error: unknown }).error === "object" && (b as { error: unknown }).error !== null;

/** POST /v1/check through the same-origin proxy. Throws ApiError with the server message. */
export async function checkCall(req: CheckRequest): Promise<CheckResult> {
  let res: Response;
  try {
    res = await fetch("/v1/check", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(req) });
  } catch {
    throw new ApiError(0, "The API is not reachable.");
  }
  const body: unknown = await res.json().catch(() => null);
  if (!res.ok) {
    if (isErrorBody(body)) throw new ApiError(res.status, body.error.message, body.error.code, body.requestId);
    throw new ApiError(res.status, `Request failed with status ${res.status}`);
  }
  return body as CheckResult;
}
