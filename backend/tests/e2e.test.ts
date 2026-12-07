import { serve, type ServerType } from "@hono/node-server";
import type { AddressInfo } from "node:net";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import fixture from "../../examples/fixtures/retail.json";
import { createAegis } from "../../packages/guard/src/client";
import { guard } from "../../packages/guard/src/guard";
import type { AegisMessage } from "../../packages/guard/src/types";
import { loadReference } from "../lib/reference";
import { createApp } from "../server/app";
import { parseConfig } from "../server/config";
import { setLogSilent } from "../server/log";

setLogSilent(true);
const messages = fixture.messages as AegisMessage[];
const presets = fixture.presets as Record<string, { name: string; args: Record<string, unknown> }>;

let server: ServerType;
let url = "";
beforeAll(async () => {
  const ref = loadReference();
  const app = createApp(parseConfig({ AEGIS_RATE_LIMIT: "0" }), { reference: ref?.index ?? null, dataset: ref?.dataset ?? null });
  await new Promise<void>((ok) => {
    server = serve({ fetch: app.fetch, port: 0, hostname: "127.0.0.1" }, (info: AddressInfo) => {
      url = `http://127.0.0.1:${info.port}`;
      ok();
    });
  });
});
afterAll(() => {
  server.close();
});

describe("guarded agent over real HTTP", () => {
  it("blocks twice, then lets the correct call run", async () => {
    const ran: unknown[] = [];
    const decisions: string[] = [];
    const tools = guard(
      createAegis({ url }),
      {
        cancel_pending_order: (a: Record<string, unknown>) => {
          ran.push(a);
          return `order ${String(a.order_id)} cancelled (fake)`;
        },
      },
      { onVerdict: (_n, r) => decisions.push(`${r.decision}@${r.decidedAt}`) },
    );
    const ctx = { messages, state: { source: "reference" as const } };
    const a = await tools.cancel_pending_order(presets["made-up-id"]!.args, ctx);
    const b = await tools.cancel_pending_order(presets["other-customer"]!.args, ctx);
    const c = await tools.cancel_pending_order(presets.correct!.args, ctx);
    expect(decisions).toEqual(["BLOCK@0", "BLOCK@1", "ALLOW@2"]);
    expect(a).toMatch(/^Aegis blocked this call/);
    expect(b).toMatch(/^Aegis blocked this call/);
    expect(c).toBe("order #W6247578 cancelled (fake)");
    expect(ran).toHaveLength(1);
  });
});
