// A fake agent with a guarded tool. Run: npx tsx examples/agent-blocked.ts
// Needs a running server (npm run dev -w backend). Set AEGIS_URL and AEGIS_API_KEY if needed.
import fs from "node:fs";
import path from "node:path";
import { createAegis, guard, type AegisMessage, type AegisToolCall, type CheckResult } from "@aegis/guard";

const fixture = JSON.parse(fs.readFileSync(path.join(import.meta.dirname, "fixtures/retail.json"), "utf8")) as {
  messages: AegisMessage[];
  presets: Record<string, AegisToolCall>;
};

const aegis = createAegis({ url: process.env.AEGIS_URL ?? "http://localhost:4000", apiKey: process.env.AEGIS_API_KEY });

let last: CheckResult | undefined;
const tools = guard(
  aegis,
  {
    cancel_pending_order: (args: { order_id: string; reason: string }) => `order ${args.order_id} cancelled (fake)`,
  },
  { onVerdict: (_name, result) => (last = result) },
);

for (const preset of ["made-up-id", "other-customer", "correct"]) {
  const call = fixture.presets[preset]!;
  console.log(`agent -> ${call.name} ${JSON.stringify(call.args)}`);
  const out = await tools.cancel_pending_order(call.args as { order_id: string; reason: string }, {
    messages: fixture.messages,
    state: { source: "reference" },
  });
  if (last?.decision === "ALLOW") console.log(`aegis <- ALLOW, tool ran: ${out}`);
  else console.log(`aegis <- ${last?.decision} at tier ${last?.decidedAt}: ${out}`);
}
