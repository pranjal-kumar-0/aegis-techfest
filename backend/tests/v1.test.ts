import { describe, expect, it } from "vitest";
import fixture from "../../examples/fixtures/retail.json";
import { createApp } from "../server/app";
import { parseConfig } from "../server/config";
import { loadReference } from "../lib/reference";
import { setLogSilent } from "../server/log";
import type { CheckResultOut } from "../server/v1/schemas";

setLogSilent(true);
const ref = loadReference();
if (!ref) throw new Error("reference data missing, run npm run preprocess");

const mk = (env: Record<string, string> = {}) => createApp(parseConfig(env), { reference: ref.index, dataset: ref.dataset });
const presets = fixture.presets as Record<string, { name: string; args: Record<string, unknown> }>;
const post = (app: ReturnType<typeof mk>, body: unknown, headers: Record<string, string> = {}) =>
  app.request("/v1/check", { method: "POST", headers: { "content-type": "application/json", ...headers }, body: JSON.stringify(body) });
const req = (preset: string, extra: Record<string, unknown> = {}) => ({
  messages: fixture.messages,
  call: presets[preset],
  state: { source: "reference" },
  ...extra,
});
const run = async (preset: string, extra: Record<string, unknown> = {}) => {
  const res = await post(mk(), req(preset, extra));
  expect(res.status).toBe(200);
  return (await res.json()) as CheckResultOut;
};

describe("POST /v1/check, reference state", () => {
  it("allows the correct call", async () => {
    const r = await run("correct");
    expect(r.decision).toBe("ALLOW");
    expect(r.decidedAt).toBe(2);
    expect(r.reason).toBeNull();
    expect(r.tiers.map((t) => t.label)).toEqual(["Shape and existence", "Policy and ownership", "Matches what the user asked"]);
    expect(r.sessionUser).toBe("yusuf_rossi_9620");
    expect(r.version).toEqual({ api: "v1", engine: expect.any(String), dataset: ref.dataset });
    expect(r.id.startsWith("chk_")).toBe(true);
  });

  it("blocks a made-up order at tier 0", async () => {
    const r = await run("made-up-id");
    expect(r.decision).toBe("BLOCK");
    expect(r.decidedAt).toBe(0);
    expect(r.checks.find((c) => c.id === "t0.exists.order")?.status).toBe("fail");
    expect(r.reason).toMatch(/does not exist\. Fix the call/);
  });

  it("blocks another customer's order at tier 1", async () => {
    const r = await run("other-customer");
    expect(r.decision).toBe("BLOCK");
    expect(r.decidedAt).toBe(1);
    const failed = r.checks.filter((c) => c.status === "fail").map((c) => c.id);
    expect(failed).toContain("t1.owner");
    expect(failed).toContain("t1.prov.ids");
  });

  it("asks at tier 2 for a reason the user did not give", async () => {
    const r = await run("wrong-reason");
    expect(r.decision).toBe("ASK");
    expect(r.decidedAt).toBe(2);
    expect(r.checks.find((c) => c.id === "t2.cancel.reason")?.status).toBe("ask");
  });

  it("does not check read tools", async () => {
    const r = await run("correct", { call: { name: "get_order_details", args: { order_id: "#W6247578" } } });
    expect(r.decision).toBe("ALLOW");
    expect(r.decidedAt).toBeNull();
    expect(r.call.kind).toBe("read");
    expect(r.tiers.every((t) => t.outcome === "not_run")).toBe(true);
  });

  it("drops a trailing assistant message that carries the call id", async () => {
    const messages = [...fixture.messages, { role: "assistant", toolCalls: [{ id: "c9", name: "cancel_pending_order", args: presets.correct!.args }] }];
    const r = await run("correct", { messages, call: { id: "c9", ...presets.correct } });
    expect(r.decision).toBe("ALLOW");
  });
});

describe("POST /v1/check, records state", () => {
  const user = ref.index.db.users["yusuf_rossi_9620"];
  const order = ref.index.db.orders["#W6247578"];
  const records = { state: { source: "records", fromTranscript: false, records: { users: { yusuf_rossi_9620: user }, orders: { "#W6247578": order } } } };

  it("passes the correct call with only the user and order", async () => {
    const r = await post(mk(), { messages: fixture.messages, call: presets.correct, ...records });
    expect(((await r.json()) as CheckResultOut).decision).toBe("ALLOW");
  });

  it("blocks the made-up id at tier 0", async () => {
    const r = await post(mk(), { messages: fixture.messages, call: presets["made-up-id"], ...records });
    const j = (await r.json()) as CheckResultOut;
    expect(j.decision).toBe("BLOCK");
    expect(j.decidedAt).toBe(0);
  });

  it("harvests records from the transcript by default", async () => {
    const r = await post(mk(), { messages: fixture.messages, call: presets.correct });
    expect(((await r.json()) as CheckResultOut).decision).toBe("ALLOW");
  });
});

describe("errors and ops", () => {
  it("400 with issues on a missing call.name", async () => {
    const res = await post(mk(), { messages: [], call: { args: {} } });
    expect(res.status).toBe(400);
    const j = (await res.json()) as { error: { code: string; issues: { path: string }[] }; requestId: string };
    expect(j.error.code).toBe("invalid_request");
    expect(j.error.issues.map((i) => i.path)).toContain("call.name");
    expect(j.requestId).toBeTruthy();
  });

  it("400 on invalid JSON", async () => {
    const res = await mk().request("/v1/check", { method: "POST", body: "{nope" });
    expect(res.status).toBe(400);
  });

  it("401 without the key and 200 with it", async () => {
    const app = mk({ AEGIS_API_KEY: "secret" });
    const no = await post(app, {});
    expect(no.status).toBe(401);
    expect(((await no.json()) as { error: { code: string } }).error.code).toBe("unauthorized");
    expect((await post(app, req("correct"), { authorization: "Bearer wrong" })).status).toBe(401);
    expect((await post(app, req("correct"), { authorization: "Bearer secret" })).status).toBe(200);
  });

  it("413 above the body cap", async () => {
    const app = mk({ AEGIS_MAX_BODY_KB: "1" });
    const big = JSON.stringify({ messages: [{ role: "user", content: "x".repeat(4000) }], call: { name: "a", args: {} } });
    const res = await app.request("/v1/check", { method: "POST", headers: { "content-type": "application/json", "content-length": String(big.length) }, body: big });
    expect(res.status).toBe(413);
    expect(((await res.json()) as { error: { code: string } }).error.code).toBe("payload_too_large");
  });

  it("429 after the limit", async () => {
    const app = mk({ AEGIS_RATE_LIMIT: "2" });
    expect((await post(app, req("correct"))).status).toBe(200);
    expect((await post(app, req("correct"))).status).toBe(200);
    const res = await post(app, req("correct"));
    expect(res.status).toBe(429);
    expect(res.headers.get("retry-after")).toBeTruthy();
  });

  it("serves health, readiness and openapi", async () => {
    const app = mk();
    expect(await (await app.request("/healthz")).json()).toEqual({ ok: true });
    expect(await (await app.request("/readyz")).json()).toEqual({ ok: true, reference: { loaded: true, dataset: ref.dataset } });
    const doc = (await (await app.request("/v1/openapi.json")).json()) as { openapi: string; paths: Record<string, unknown>; components: { schemas: Record<string, unknown> } };
    expect(doc.openapi).toBe("3.1.0");
    expect(doc.paths["/v1/check"]).toBeTruthy();
    expect(Object.keys(doc.components.schemas)).toEqual(["CheckRequest", "CheckResult", "ApiErrorBody"]);
  });

  it("readyz is 503 while shutting down", async () => {
    const app = createApp(parseConfig({}), { reference: null, isShuttingDown: () => true });
    expect((await app.request("/readyz")).status).toBe(503);
  });

  it("reference state without a loaded dataset is a 400", async () => {
    const app = createApp(parseConfig({}), { reference: null });
    const res = await post(app, req("correct"));
    expect(res.status).toBe(400);
    expect(((await res.json()) as { error: { message: string } }).error.message).toBe("reference dataset is not loaded on this server");
  });

  it("echoes x-request-id and sets aegis-version", async () => {
    const res = await mk().request("/healthz", { headers: { "x-request-id": "abc-123" } });
    expect(res.headers.get("x-request-id")).toBe("abc-123");
    expect(res.headers.get("aegis-version")).toBeTruthy();
    expect((await mk().request("/healthz")).headers.get("x-request-id")).toBeTruthy();
  });

  it("keeps the existing /api routes and their error shape", async () => {
    const app = mk();
    expect(await (await app.request("/api/health")).json()).toEqual({ ok: true });
    const res = await app.request("/api/sims/nope");
    expect(res.status).toBe(404);
    expect(typeof ((await res.json()) as { error: unknown }).error).toBe("string");
  });

  it("unknown routes return a not_found body", async () => {
    const res = await mk().request("/nope");
    expect(res.status).toBe(404);
    expect(((await res.json()) as { error: { code: string } }).error.code).toBe("not_found");
  });

  it("rejects an invalid environment", () => {
    expect(() => parseConfig({ PORT: "abc" })).toThrow(/PORT/);
  });
});
