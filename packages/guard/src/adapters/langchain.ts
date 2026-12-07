import type { Aegis } from "../client";
import type { GuardContext } from "../guard";
import { CLOSED_REFUSAL } from "../guard";

type ToolLike = { name: string; invoke(input: unknown, config?: unknown): Promise<unknown> };

/**
 * Wrap a LangChain tool so `invoke` checks the call first. Works for LangGraph ToolNode when
 * tools are wrapped before they are passed in. On BLOCK or ASK the reason is returned as the tool output.
 */
export function guardTool<T extends ToolLike>(tool: T, aegis: Aegis, getContext: () => GuardContext): T {
  return new Proxy(tool, {
    get(target, prop, receiver) {
      if (prop !== "invoke") return Reflect.get(target, prop, receiver) as unknown;
      return async (input: unknown, config?: unknown) => {
        const ctx = getContext();
        const raw = input && typeof input === "object" && "args" in input ? (input as { args: unknown }).args : input;
        const args = raw && typeof raw === "object" && !Array.isArray(raw) ? (raw as Record<string, unknown>) : {};
        const id = input && typeof input === "object" && "id" in input && typeof (input as { id: unknown }).id === "string" ? (input as { id: string }).id : ctx.callId;
        try {
          const r = await aegis.check({ messages: ctx.messages, call: { id, name: target.name, args }, userId: ctx.userId, state: ctx.state });
          if (r.decision !== "ALLOW") return r.reason ?? "Aegis did not allow this call.";
        } catch {
          return CLOSED_REFUSAL;
        }
        return target.invoke(input, config);
      };
    },
  });
}
