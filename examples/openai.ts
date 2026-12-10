// Check a tool call from an OpenAI Chat Completions response. No OpenAI package, no network to OpenAI.
import { createAegis } from "@aegis/guard";
import { fromOpenAI, toolCallFromOpenAI, type OpenAIChatMessage } from "@aegis/guard/openai";

const history: OpenAIChatMessage[] = [
  { role: "system", content: "You are a retail support agent." },
  { role: "user", content: "Cancel order #W6247578, I no longer need it." },
  { role: "assistant", content: null, tool_calls: [{ id: "c1", type: "function", function: { name: "get_order_details", arguments: '{"order_id":"#W6247578"}' } }] },
  { role: "tool", tool_call_id: "c1", content: '{"order_id":"#W6247578","user_id":"yusuf_rossi_9620","status":"pending"}' },
];
const proposed = { id: "c2", type: "function", function: { name: "cancel_pending_order", arguments: '{"order_id":"#W6247578","reason":"no longer needed"}' } };

const aegis = createAegis({ url: process.env.AEGIS_URL ?? "http://localhost:4000" });
const result = await aegis.check({
  messages: fromOpenAI(history),
  call: toolCallFromOpenAI(proposed),
  userId: "yusuf_rossi_9620",
  state: { source: "reference" },
});
// On BLOCK or ASK, send result.reason back as the tool message and let the model retry.
console.log(result.decision, result.reason);
