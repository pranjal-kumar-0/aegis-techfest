import type { AegisMessage, AegisToolCall } from "../types";

export type AnthropicBlock =
  | { type: "text"; text: string }
  | { type: "tool_use"; id: string; name: string; input: unknown }
  | { type: "tool_result"; tool_use_id: string; content?: string | { type: string; text?: string }[]; is_error?: boolean }
  | { type: string };
export type AnthropicMessage = { role: "user" | "assistant"; content: string | AnthropicBlock[] };

type ToolUse = Extract<AnthropicBlock, { type: "tool_use" }>;
type ToolResult = Extract<AnthropicBlock, { type: "tool_result" }>;
type TextBlock = Extract<AnthropicBlock, { type: "text" }>;

const isToolUse = (b: AnthropicBlock): b is ToolUse => b.type === "tool_use";
const isToolResult = (b: AnthropicBlock): b is ToolResult => b.type === "tool_result";
const isText = (b: AnthropicBlock): b is TextBlock => b.type === "text";

const asArgs = (v: unknown): Record<string, unknown> => (v && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, unknown>) : {});

export function toolCallFromAnthropic(block: { id: string; name: string; input: unknown }): AegisToolCall {
  return { id: block.id, name: block.name, args: asArgs(block.input) };
}

const resultText = (c: ToolResult["content"]): string =>
  typeof c === "string" ? c : Array.isArray(c) ? c.map((p) => p.text ?? "").join("") : "";

/** Messages API history to Aegis messages. tool_use becomes toolCalls, tool_result becomes a tool message. */
export function fromAnthropic(messages: AnthropicMessage[]): AegisMessage[] {
  const out: AegisMessage[] = [];
  for (const m of messages) {
    if (typeof m.content === "string") {
      out.push(m.role === "user" ? { role: "user", content: m.content } : { role: "assistant", content: m.content });
      continue;
    }
    if (m.role === "assistant") {
      const content = m.content.filter(isText).map((b) => b.text).join("");
      const toolCalls = m.content.filter(isToolUse).map((b) => ({ id: b.id, name: b.name, args: asArgs(b.input) }));
      out.push({ role: "assistant", content: content || null, ...(toolCalls.length ? { toolCalls } : {}) });
    } else {
      for (const b of m.content) {
        if (isToolResult(b)) out.push({ role: "tool", toolCallId: b.tool_use_id, content: resultText(b.content), ...(b.is_error ? { error: true } : {}) });
      }
      const t = m.content.filter(isText).map((b) => b.text).join("");
      if (t) out.push({ role: "user", content: t });
    }
  }
  return out;
}
