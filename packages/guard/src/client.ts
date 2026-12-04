import type { AegisToolCall, ApiErrorBody, ApiErrorCode, CheckRequest, CheckResult } from "./types";

export type AegisOptions = { url: string; apiKey?: string; timeoutMs?: number; fetch?: typeof fetch };
export type CheckInput = Omit<CheckRequest, "call"> & { call: AegisToolCall };
export interface Aegis {
  check(input: CheckInput): Promise<CheckResult>;
}

export class AegisError extends Error {
  code: ApiErrorCode | "network" | "timeout";
  status: number;
  requestId?: string;
  constructor(code: AegisError["code"], message: string, status: number, requestId?: string) {
    super(message);
    this.name = "AegisError";
    this.code = code;
    this.status = status;
    this.requestId = requestId;
  }
}

/** HTTP client for POST {url}/v1/check. */
export function createAegis(opts: AegisOptions): Aegis {
  const base = opts.url.replace(/\/+$/, "");
  const timeoutMs = opts.timeoutMs ?? 3000;
  return {
    async check(input) {
      const f = opts.fetch ?? fetch;
      const ctl = new AbortController();
      const timer = setTimeout(() => ctl.abort(), timeoutMs);
      const headers: Record<string, string> = { "content-type": "application/json" };
      if (opts.apiKey) headers.authorization = `Bearer ${opts.apiKey}`;
      let res: Response;
      try {
        res = await f(`${base}/v1/check`, { method: "POST", headers, body: JSON.stringify(input), signal: ctl.signal });
      } catch (err) {
        if (ctl.signal.aborted) throw new AegisError("timeout", `Aegis did not answer within ${timeoutMs} ms.`, 0);
        throw new AegisError("network", err instanceof Error ? err.message : "Network error.", 0);
      } finally {
        clearTimeout(timer);
      }
      const requestId = res.headers.get("x-request-id") ?? undefined;
      let body: unknown;
      try {
        body = await res.json();
      } catch {
        throw new AegisError("internal", `Unreadable response (HTTP ${res.status}).`, res.status, requestId);
      }
      if (!res.ok) {
        const e = (body as Partial<ApiErrorBody>).error;
        throw new AegisError(e?.code ?? "internal", e?.message ?? `HTTP ${res.status}`, res.status, requestId);
      }
      return body as CheckResult;
    },
  };
}
