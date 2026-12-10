// Wrap LangChain tools before passing them to a LangGraph ToolNode. No LangChain package is installed here,
// so the tool is a small stand-in with the same `name` and `invoke` shape.
import { createAegis, type AegisMessage } from "@aegis/guard";
import { guardTool } from "@aegis/guard/langchain";

const messages: AegisMessage[] = [{ role: "user", content: "Cancel order #W6247578, I no longer need it." }];
const cancelTool = {
  name: "cancel_pending_order",
  invoke: async (input: unknown) => `cancelled ${JSON.stringify(input)}`,
};

const aegis = createAegis({ url: process.env.AEGIS_URL ?? "http://localhost:4000" });
const safe = guardTool(cancelTool, aegis, () => ({ messages, userId: "yusuf_rossi_9620", state: { source: "reference" } }));

// Pass [safe] to new ToolNode([safe]). A blocked call returns the reason as the tool output.
console.log(await safe.invoke({ order_id: "#W6247578", reason: "no longer needed" }));
