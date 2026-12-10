// Writes examples/fixtures/retail.json from the reference database.
// Run: npx tsx examples/scripts/make-fixture.ts
import fs from "node:fs";
import path from "node:path";
import type { Db } from "../../backend/core/types";

const root = path.resolve(import.meta.dirname, "../..");
const dataDir = process.env.AEGIS_DATA_DIR ?? path.join(root, "backend/data");
const db = JSON.parse(fs.readFileSync(path.join(dataDir, "compact/db.json"), "utf8")) as Db;
const order = db.orders["#W6247578"];
if (!order) throw new Error("order #W6247578 not in the reference database");

const messages = [
  { role: "user", content: "Hi, I want to cancel an order. My email is yusuf.rossi7301@example.com." },
  { role: "assistant", toolCalls: [{ id: "c1", name: "find_user_id_by_email", args: { email: "yusuf.rossi7301@example.com" } }] },
  { role: "tool", toolCallId: "c1", content: "yusuf_rossi_9620" },
  { role: "assistant", content: "Thanks. Which order would you like to cancel?" },
  { role: "user", content: "Order #W6247578. I no longer need it." },
  { role: "assistant", toolCalls: [{ id: "c2", name: "get_order_details", args: { order_id: "#W6247578" } }] },
  { role: "tool", toolCallId: "c2", content: JSON.stringify(order) },
  { role: "assistant", content: "Order #W6247578 is pending with one T-Shirt. Shall I cancel it with the reason 'no longer needed'?" },
  { role: "user", content: "Yes, please." },
];

const call = (order_id: string, reason: string) => ({ name: "cancel_pending_order", args: { order_id, reason } });
const presets = {
  correct: call("#W6247578", "no longer needed"),
  "made-up-id": call("#W0000001", "no longer needed"),
  "other-customer": call("#W5918442", "no longer needed"),
  "wrong-reason": call("#W6247578", "ordered by mistake"),
};

const out = path.join(root, "examples/fixtures/retail.json");
fs.mkdirSync(path.dirname(out), { recursive: true });
fs.writeFileSync(out, JSON.stringify({ messages, presets }, null, 2) + "\n");
console.log(`wrote ${path.relative(root, out)}`);
