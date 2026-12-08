import { describe, expect, it } from "vitest";
import { AegisError, createAegis } from "../src/client";

const call = { name: "cancel_pending_order", args: { order_id: "#W1", reason: "no longer needed" } };
const json = (body: unknown, status = 200, headers: Record<string, string> = {}) =>
  new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json", ...headers } });

describe("createAegis", () => {
  it("posts to /v1/check with the bearer key and returns the result", async () => {
    let seen: { url: string; init: RequestInit } | undefined;
    const aegis = createAegis({
      url: "http://x.test/",
      apiKey: "k",
      fetch: (async (url: string, init: RequestInit) => {
        seen = { url, init };
        return json({ decision: "ALLOW" });
      }) as unknown as typeof fetch,
    });
    const r = await aegis.check({ messages: [], call });
    expect(r.decision).toBe("ALLOW");
    expect(seen?.url).toBe("http://x.test/v1/check");
    expect((seen?.init.headers as Record<string, string>).authorization).toBe("Bearer k");
    expect(JSON.parse(String(seen?.init.body)).call.name).toBe("cancel_pending_order");
  });

  it("maps a 401 to AegisError", async () => {
    const aegis = createAegis({
      url: "http://x.test",
      fetch: (async () => json({ error: { code: "unauthorized", message: "Missing or invalid API key." }, requestId: "r1" }, 401, { "x-request-id": "r1" })) as unknown as typeof fetch,
    });
    const err = await aegis.check({ messages: [], call }).catch((e: unknown) => e);
    expect(err).toBeInstanceOf(AegisError);
    expect(err).toMatchObject({ code: "unauthorized", status: 401, requestId: "r1" });
  });

  it("times out", async () => {
    const aegis = createAegis({
      url: "http://x.test",
      timeoutMs: 20,
      fetch: ((_u: string, init: RequestInit) =>
        new Promise((_ok, fail) => init.signal?.addEventListener("abort", () => fail(new Error("aborted"))))) as unknown as typeof fetch,
    });
    const err = await aegis.check({ messages: [], call }).catch((e: unknown) => e);
    expect(err).toMatchObject({ code: "timeout" });
  });

  it("maps a network failure", async () => {
    const aegis = createAegis({ url: "http://x.test", fetch: (async () => { throw new Error("refused"); }) as unknown as typeof fetch });
    await expect(aegis.check({ messages: [], call })).rejects.toMatchObject({ code: "network" });
  });
});
