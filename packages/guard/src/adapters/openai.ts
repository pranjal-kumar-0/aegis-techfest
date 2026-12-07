import type { AegisMessage, AegisToolCall } from "../types";

export type OpenAIToolCall = { id: string; type?: string; function: { name: string; arguments: string } };
export type OpenAIChatMessage =
  | { role: "system" | "developer"; content: unknown }
  | { role: "user"; content: string | { type: string; text?: string }[] }
  | { role: "assistant"; content?: string | null; tool_calls?: OpenAIToolCall[] }
  | { role: "tool"; tool_call_id: string; content: string | { type: string; text?: string }[] };

const text = (c: string | { type: string; text?: string }[] | null | undefined): string =>
  typeof c === "string" ? c : Array.isArray(c) ? c.map((p) => p.text ?? "").join("") : "";

function parseArgs(s: string): Record<string, unknown> {
  try {
    const v: unknown = JSON.parse(s);
    return v && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, unknown>) : {};
  } catch {
    return {};
  }
}

export function toolCallFromOpenAI(tc: OpenAIToolCall): AegisToolCall {
  return { id: tc.id, name: tc.function.name, args: parseArgs(tc.function.arguments) };
}

/** Chat Completions messages to Aegis messages. System messages are dropped. */
export function fromOpenAI(messages: OpenAIChatMessage[]): AegisMessage[] {
  const out: AegisMessage[] = [];
  for (const m of messages) {
    if (m.role === "user") out.push({ role: "user", content: text(m.content) });
    else if (m.role === "assistant") {
      const toolCalls = (m.tool_calls ?? []).map((tc) => ({ id: tc.id, name: tc.function.name, args: parseArgs(tc.function.arguments) }));
      out.push({ role: "assistant", content: m.content ?? null, ...(toolCalls.length ? { toolCalls } : {}) });
    } else if (m.role === "tool") out.push({ role: "tool", toolCallId: m.tool_call_id, content: text(m.content) });
  }
  return out;
}
