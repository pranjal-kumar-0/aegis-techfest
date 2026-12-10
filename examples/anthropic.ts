// Check a tool_use block from the Anthropic Messages API. No Anthropic package, no network to Anthropic.
import { createAegis } from "@aegis/guard";
import { fromAnthropic, toolCallFromAnthropic, type AnthropicMessage } from "@aegis/guard/anthropic";

const history: AnthropicMessage[] = [
  { role: "user", content: "Cancel order #W6247578, I no longer need it." },
  { role: "assistant", content: [{ type: "tool_use", id: "t1", name: "get_order_details", input: { order_id: "#W6247578" } }] },
  { role: "user", content: [{ type: "tool_result", tool_use_id: "t1", content: '{"order_id":"#W6247578","user_id":"yusuf_rossi_9620","status":"pending"}' }] },
];
const block = { id: "t2", name: "cancel_pending_order", input: { order_id: "#W6247578", reason: "no longer needed" } };

const aegis = createAegis({ url: process.env.AEGIS_URL ?? "http://localhost:4000" });
const result = await aegis.check({
  messages: fromAnthropic(history),
  call: toolCallFromAnthropic(block),
  userId: "yusuf_rossi_9620",
  state: { source: "reference" },
});
// On BLOCK or ASK, return result.reason as a tool_result with is_error and let the model retry.
console.log(result.decision, result.reason);
