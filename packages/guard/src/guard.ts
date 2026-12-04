import type { Aegis } from "./client";
import { AegisError } from "./client";
import type { AegisMessage, CheckResult, StateInput } from "./types";

export type GuardContext = { messages: AegisMessage[]; callId?: string; userId?: string; state?: StateInput };
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type ToolHandler<A = any, R = unknown> = (args: A, ctx: GuardContext) => R | Promise<R>;
export type GuardOptions = {
  /** tool names to check; default: every handler */
  only?: string[];
  /** ASK result: return the reason to the agent (default) or run the tool anyway */
  onAsk?: "return-reason" | "execute";
  /** on network error or 5xx: closed returns a refusal string, open runs the tool. default "closed" */
  failMode?: "closed" | "open";
  onVerdict?: (name: string, result: CheckResult) => void;
};

export const CLOSED_REFUSAL = "Aegis could not check this call, so it was not executed. Try again shortly.";

type Guarded<H extends Record<string, ToolHandler>> = {
  [K in keyof H]: (args: Parameters<H[K]>[0], ctx: GuardContext) => Promise<Awaited<ReturnType<H[K]>> | string>;
};

/**
 * Wrap tool handlers so each call is checked before it runs.
 * On BLOCK, or ASK with "return-reason", the wrapper returns the reason string and never calls the handler.
 */
export function guard<H extends Record<string, ToolHandler>>(aegis: Aegis, handlers: H, opts: GuardOptions = {}): Guarded<H> {
  const onAsk = opts.onAsk ?? "return-reason";
  const failMode = opts.failMode ?? "closed";
  const out: Record<string, unknown> = {};
  for (const [name, handler] of Object.entries(handlers)) {
    if (opts.only && !opts.only.includes(name)) {
      out[name] = async (args: unknown, ctx: GuardContext) => handler(args, ctx);
      continue;
    }
    out[name] = async (args: Record<string, unknown>, ctx: GuardContext) => {
      let result: CheckResult;
      try {
        result = await aegis.check({
          messages: ctx.messages,
          call: { id: ctx.callId, name, args },
          userId: ctx.userId,
          state: ctx.state,
        });
      } catch (err) {
        const retryable = err instanceof AegisError ? err.code === "network" || err.code === "timeout" || err.code === "rate_limited" || err.status >= 500 : true;
        if (!retryable) throw err;
        return failMode === "open" ? handler(args, ctx) : CLOSED_REFUSAL;
      }
      opts.onVerdict?.(name, result);
      if (result.decision === "ALLOW") return handler(args, ctx);
      if (result.decision === "ASK" && onAsk === "execute") return handler(args, ctx);
      return result.reason ?? "Aegis did not allow this call.";
    };
  }
  return out as Guarded<H>;
}
