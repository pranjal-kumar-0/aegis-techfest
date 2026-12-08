import { describe, expect, it } from "vitest";
import { fromAnthropic, toolCallFromAnthropic } from "../src/adapters/anthropic";
import { fromOpenAI, toolCallFromOpenAI } from "../src/adapters/openai";
import { guardTool } from "../src/adapters/langchain";
import type { Aegis } from "../src/client";

describe("OpenAI adapter", () => {
  it("converts a transcript", () => {
    const out = fromOpenAI([
      { role: "system", content: "be nice" },
      { role: "user", content: "cancel #W1" },
      { role: "assistant", content: null, tool_calls: [{ id: "c1", type: "function", function: { name: "get_order_details", arguments: '{"order_id":"#W1"}' } }] },
      { role: "tool", tool_call_id: "c1", content: '{"order_id":"#W1"}' },
    ]);
    expect(out).toEqual([
      { role: "user", content: "cancel #W1" },
      { role: "assistant", content: null, toolCalls: [{ id: "c1", name: "get_order_details", args: { order_id: "#W1" } }] },
      { role: "tool", toolCallId: "c1", content: '{"order_id":"#W1"}' },
    ]);
    expect(toolCallFromOpenAI({ id: "c2", function: { name: "x", arguments: "not json" } })).toEqual({ id: "c2", name: "x", args: {} });
  });
});

describe("Anthropic adapter", () => {
  it("converts tool_use and tool_result blocks", () => {
    const out = fromAnthropic([
      { role: "user", content: "cancel #W1" },
      { role: "assistant", content: [{ type: "text", text: "Looking." }, { type: "tool_use", id: "t1", name: "get_order_details", input: { order_id: "#W1" } }] },
      { role: "user", content: [{ type: "tool_result", tool_use_id: "t1", content: "Error: not found", is_error: true }] },
    ]);
    expect(out).toEqual([
      { role: "user", content: "cancel #W1" },
      { role: "assistant", content: "Looking.", toolCalls: [{ id: "t1", name: "get_order_details", args: { order_id: "#W1" } }] },
      { role: "tool", toolCallId: "t1", content: "Error: not found", error: true },
    ]);
    expect(toolCallFromAnthropic({ id: "t2", name: "y", input: { a: 1 } })).toEqual({ id: "t2", name: "y", args: { a: 1 } });
  });
});

describe("LangChain adapter", () => {
  it("returns the reason instead of invoking a blocked tool", async () => {
    let invoked = 0;
    const tool = { name: "cancel_pending_order", description: "d", invoke: async (_i: unknown) => { invoked++; return "ran"; } };
    const block = { check: async () => ({ decision: "BLOCK", reason: "no" }) } as unknown as Aegis;
    const allow = { check: async () => ({ decision: "ALLOW", reason: null }) } as unknown as Aegis;
    const ctx = () => ({ messages: [] });
    expect(await guardTool(tool, block, ctx).invoke({ order_id: "#W1" })).toBe("no");
    expect(invoked).toBe(0);
    expect(await guardTool(tool, allow, ctx).invoke({ order_id: "#W1" })).toBe("ran");
    expect(guardTool(tool, allow, ctx).description).toBe("d");
  });
});
