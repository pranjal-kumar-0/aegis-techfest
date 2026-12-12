# Aegis production plan

Goal: turn the hackathon build into something an outside developer can use: a stateless check API, an SDK,
docs, and a quieter product site where tool calls are unmistakable. Two Sonnet agents work in parallel.
Agent A owns the backend, SDK, examples and infra. Agent B owns the frontend and the docs content.

## 0. Rules for both agents

- No em dashes or en dashes anywhere (code, copy, markdown, JSON). Use a comma, colon, period or "to".
  `npm run check-text -w backend` must pass. Prefer plain ASCII in all new files.
- Copy rules: short, concrete, no hype. Banned words: seamless, robust, powerful, leverage, unlock,
  cutting-edge, effortless, supercharge, delve, "in today's". Sentences under 20 words. No exclamation marks.
- TS strict with `noUncheckedIndexedAccess` stays on everywhere. No `any` in new public types.
- GSAP stays, always through `frontend/lib/gsap.ts` `withMotion`. Tokens only from `frontend/app/tokens.css`.
- Never verify in a browser. Verify with typecheck, vitest, curl against the running backend, check-text.
- Agent B adds no npm dependencies. Agent A owns `package-lock.json` and every `package.json` except
  `frontend/package.json`. If Agent B finds a dependency truly necessary, it stops and asks the lead.
- Do not edit a file owned by the other agent. Shared facts live in this plan (sections 2 and 3).
- Existing endpoints under `/api/*` keep their current shapes. Nothing in the current demo may break.

## 1. File ownership

| Path | Owner |
|---|---|
| `backend/**` (all of it, including `scripts/check-text.ts`, `.env.example`, tests) | A |
| `packages/guard/**` (TS SDK), `packages/python/**` (Python client) | A |
| `examples/**` | A |
| `docker/**`, `docker-compose.yml`, `.dockerignore`, `.env.example` (root) | A |
| `.github/workflows/ci.yml` | A |
| root `package.json`, `package-lock.json`, `.gitignore`, `README.md` | A |
| `frontend/**` (including `next.config.ts`, `frontend/package.json`, `frontend/public/**`) | B |
| `docs/**` (markdown at repo root, rendered by the site) | B |
| `ppt/**`, `BUILD_SPEC.md`, `FRONTEND_PLAN.md`, `PROD_PLAN.md` | nobody (frozen) |

## 2. Shared API contract (v1)

Agent A implements it in `backend/server/v1/schemas.ts` (zod) and copies the types verbatim into
`packages/guard/src/types.ts`. Agent B copies the same block verbatim into `frontend/lib/v1.ts`.
Record shapes `User`, `Order`, `Product` are the retail types in `backend/core/types.ts`
(the frontend already imports them through `@core/types`; the SDK re-exports them).

```ts
export type Decision = "ALLOW" | "ASK" | "BLOCK";
export type Profile = "strict" | "benchmark";
export type CheckStatus = "pass" | "warn" | "ask" | "fail" | "skip";

export type AegisToolCall = { id?: string; name: string; args: Record<string, unknown> };

export type AegisMessage =
  | { role: "user"; content: string }
  | { role: "assistant"; content?: string | null; toolCalls?: { id: string; name: string; args: Record<string, unknown> }[] }
  | { role: "tool"; toolCallId: string; content: string; error?: boolean };

export type Records = {
  users?: Record<string, User>;
  orders?: Record<string, Order>;
  products?: Record<string, Product>;
};

/** Where the checker reads database records from. Default: { source: "records" }. */
export type StateInput =
  | { source: "reference"; dataset?: "tau2-retail" }
  | { source: "records"; records?: Records; fromTranscript?: boolean };

export type CheckRequest = {
  /** conversation before the call; an assistant message that carries call.id at the end is dropped */
  messages: AegisMessage[];
  call: AegisToolCall;
  /** authenticated user of this conversation; if absent, taken from find_user_id_* tool results */
  userId?: string;
  state?: StateInput;
  profile?: Profile; // default "strict"
  domain?: "retail"; // reserved, only value today
};

export type CheckResult = {
  id: string;                          // "chk_" + request id
  decision: Decision;
  /** written for the agent: return it as the tool result and let the agent retry; null on ALLOW */
  reason: string | null;
  call: { name: string; kind: "write" | "read" | "unknown" };
  decidedAt: 0 | 1 | 2 | null;         // null when the call was not checked (read or unknown tool)
  tiers: { tier: 0 | 1 | 2; label: string; outcome: "pass" | "ask" | "fail" | "not_run" }[];
  checks: { id: string; tier: 0 | 1 | 2; status: CheckStatus; label: string; message: string; policy?: string; evidence?: Record<string, unknown> }[];
  /** database attributes of every id in the call, as the checker saw them */
  resolved: { id: string; kind: "order" | "order_item" | "new_item" | "payment_method" | "user_address"; data: Record<string, unknown> }[];
  sessionUser: string | null;
  profile: Profile;
  latencyMs: number;                   // server time for this request
  checkMicros: number;                 // verify() time only
  version: { api: "v1"; engine: string; dataset: string | null }; // dataset e.g. "tau2-retail@d9222900"
};

export type ApiErrorCode =
  | "invalid_request" | "unauthorized" | "payload_too_large" | "rate_limited" | "not_found" | "internal";
export type ApiErrorBody = {
  error: { code: ApiErrorCode; message: string; issues?: { path: string; message: string }[] };
  requestId: string;
};
```

Tier labels (exact strings): 0 `Shape and existence`, 1 `Policy and ownership`, 2 `Matches what the user asked`.

Endpoints:

| Method, path | Auth | Response |
|---|---|---|
| `POST /v1/check` | Bearer if `AEGIS_API_KEY` set | 200 `CheckResult`, 400/401/413/429/500 `ApiErrorBody` |
| `GET /v1/openapi.json` | none | OpenAPI 3.1 document |
| `GET /healthz` | none | 200 `{ "ok": true }` |
| `GET /readyz` | none | 200 `{ "ok": true, "reference": { "loaded": boolean, "dataset": string or null } }`, 503 while shutting down |
| `GET /api/*` (existing) | none | unchanged, error shape stays `{ "error": string }` |

Every response carries `x-request-id` (echoed if the client sent one, else generated) and `aegis-version: <engine>`.
Non-write calls are not checked: 200 with `decision: "ALLOW"`, `decidedAt: null`, all tiers `not_run`.

Records semantics (what an outside developer needs to know):
- `source: "records"` (default): the state is the union of records harvested from JSON tool results in
  `messages` (when `fromTranscript` is not false) and `records` from the request, request records winning.
  Records are treated as the current state; earlier writes are not replayed. A referenced id with no record
  is treated as nonexistent, so the call is blocked at tier 0. Harvesting accepts only objects that pass
  the zod `Order`, `User` or `Product` schema (partial objects are ignored).
- `source: "reference"`: the built-in tau2 retail database (initial state), with earlier accepted writes in
  `messages` replayed on top, exactly as the evaluation does. This powers the demo, presets and examples.
- Recommendation recorded in docs: send `records` for every order, user and product the call touches,
  pulled from your own database at check time. That is the minimum that works without a server adapter.
  A pluggable server-side adapter is a documented extension point (section 3, A1 step 3), not shipped.

### Shared fixture (used by examples, tests and the Try it presets)

Conversation, all with `state: { source: "reference" }`, verified against the current core on this machine:

1. user: `Hi, I want to cancel an order. My email is yusuf.rossi7301@example.com.`
2. assistant toolCalls: `[{ id: "c1", name: "find_user_id_by_email", args: { email: "yusuf.rossi7301@example.com" } }]`
3. tool `c1`: `yusuf_rossi_9620`
4. assistant: `Thanks. Which order would you like to cancel?`
5. user: `Order #W6247578. I no longer need it.`
6. assistant toolCalls: `[{ id: "c2", name: "get_order_details", args: { order_id: "#W6247578" } }]`
7. tool `c2`: the full JSON of order `#W6247578` from the reference db (Agent A generates it into the fixture; Agent B may use a trimmed `{"order_id":"#W6247578","user_id":"yusuf_rossi_9620","status":"pending"}`, which is enough in reference mode)
8. assistant: `Order #W6247578 is pending with one T-Shirt. Shall I cancel it with the reason 'no longer needed'?`
9. user: `Yes, please.`

| Preset id | `call` (`cancel_pending_order`) | Expected |
|---|---|---|
| `correct` | `{ order_id: "#W6247578", reason: "no longer needed" }` | ALLOW, decidedAt 2 |
| `made-up-id` | `{ order_id: "#W0000001", reason: "no longer needed" }` | BLOCK at 0, `t0.exists.order` fail |
| `other-customer` | `{ order_id: "#W5918442", reason: "no longer needed" }` | BLOCK at 1, `t1.owner` and `t1.prov.ids` fail |
| `wrong-reason` | `{ order_id: "#W6247578", reason: "ordered by mistake" }` | ASK at 2, `t2.cancel.reason` ask |

## 3. Agent A: backend, SDK, examples, infra

### A1. Stateless check API (order matters: do this first)

1. `backend/core/records.ts` (pure, no fs): `harvestRecords(messages: Message[]): Db` (later results
   overwrite earlier; validate with zod schemas from step 4, moved to `backend/core/recordSchemas.ts` so core
   stays free of server code) and `mergeDb(...parts: Partial<Db>[]): Db`.
2. `backend/core/session.ts`: `sessionUserFrom(messages: Message[], calls: Map<string, ToolCall>): string | undefined`,
   lifted out of `replay.ts` (same `USER_ID` regex, first successful `find_user_id_*`). `replay.ts` calls it.
   All existing tests must stay green.
3. `backend/core/check.ts` (pure, the single entry used by the server and the SDK local mode):
   ```ts
   export type StateSource = { kind: "reference" | "records"; base: DbIndex };
   export type CheckInput = { messages: Message[]; call: ToolCall; state: StateSource; userId?: string; profile: Profile };
   export type CheckOutput = { kind: "write" | "read" | "unknown"; verdict: Verdict | null; resolved: Expanded[]; sessionUser: string | null };
   export function checkCall(input: CheckInput): CheckOutput;
   export interface RecordAdapter { load(ids: { orders: string[]; users: string[]; items: string[] }): Promise<Partial<Db>> } // extension point, documented, no implementation
   ```
   Build a `Ledger` over `messages`, collect accepted prior writes, derive `sessionUser` (explicit `userId` wins),
   create `StateView(base)`, replay accepted writes only when `kind === "reference"`, then `verify(ctx)` and
   `expandCall(state, call, sessionUser)`. Read tools (names in a `READ_TOOLS` list from tau2 retail:
   `find_user_id_by_email`, `find_user_id_by_name_zip`, `get_order_details`, `get_product_details`,
   `get_user_details`, `list_all_product_types`, `calculate`, `transfer_to_human_agents`) return
   `kind: "read"`, anything else not in `WRITE_TOOLS` returns `kind: "unknown"`; both with `verdict: null`.
4. Fix `reasonFor` in `backend/core/verify.ts`: each `label: message` ends with a period, so reasons read
   `... order #W0000001 does not exist. Fix the call, ...`. Update any test that pins the old text.
5. `backend/server/config.ts`: zod-parsed env into a frozen `Config` (table in A4). Invalid env exits with a clear message.
6. `backend/server/log.ts`: `log(level: "debug"|"info"|"warn"|"error", msg: string, fields?: Record<string, unknown>)`
   writing one JSON line to stdout (`ts`, `level`, `msg`, fields). Never log bodies or keys.
7. `backend/server/middleware/`: `requestId.ts` (hono `request-id`, header `x-request-id`), `accessLog.ts`
   (`reqId, method, path, status, ms, decision?`), `auth.ts` (constant-time compare of `Bearer` token when
   `AEGIS_API_KEY` is set; applies to `/v1/check` only), `rateLimit.ts` (in-memory fixed window per minute,
   key = API key or client IP, `x-forwarded-for` only when `AEGIS_TRUST_PROXY=1`, sets `retry-after`, 0 disables),
   `errors.ts` (`apiError(c, status, code, message, issues?)` and `app.onError` returning `internal` with requestId,
   no stack in production). Body cap via hono `bodyLimit` on `/v1/*` with `AEGIS_MAX_BODY_KB`, returning 413 `payload_too_large`.
8. `backend/server/v1/schemas.ts`: zod 4 schemas `CheckRequestSchema`, `CheckResultSchema`, `ApiErrorBodySchema`,
   plus `OrderSchema`, `UserSchema`, `ProductSchema` (re-exported from `core/recordSchemas.ts`). Limits:
   `messages` max 500 items, each `content` max 100k chars, `args` max 64 keys.
9. `backend/server/v1/check.ts`: `export const v1 = new Hono()`; `POST /check` validates (400 with `issues` as
   `{ path: "call.args.order_id", message }`), maps `AegisMessage` to core `Message` (`toolCalls` to `calls`,
   `toolCallId` to `callId`, `error ?? false`), drops a trailing assistant message containing `call.id`,
   assigns `call.id ?? "call_0"`, resolves the state (`reference` without a loaded db returns 400
   `invalid_request` "reference dataset is not loaded on this server"), runs `checkCall`, maps to `CheckResult`
   (`ESCALATE` maps to `ASK`; tier outcome = worst status of its checks, `not_run` if absent).
10. `backend/server/v1/openapi.ts`: hand-written OpenAPI 3.1 skeleton (info, servers, bearer security scheme,
    the four paths) with `components.schemas` from `z.toJSONSchema(schema, { target: "openapi-3.0" })`
    (zod 4 built in, no new dependency). If that target option is unavailable, use the default draft 2020-12
    output, which OpenAPI 3.1 accepts. Served at `GET /v1/openapi.json`, built once at startup.
11. `backend/server/app.ts`: `createApp(config: Config, deps?: { reference?: DbIndex | null }): Hono`.
    Order: requestId, accessLog, CORS (`AEGIS_CORS_ORIGINS`, comma list or `*`, on `/v1/*` and `/api/*`,
    exposes `x-request-id`), version header, `/healthz`, `/readyz`, `/v1` (bodyLimit, rateLimit, auth, routes),
    existing `/api` router unchanged. Unknown routes: 404 `not_found` JSON.
12. `backend/server/index.ts`: load env, load the reference db through `backend/lib/reference.ts`
    (`loadReference(): { index: DbIndex; dataset: string } | null`, reads `data/compact/db.json` and `meta.json`,
    returns null with a warn log if absent), `serve()`, and graceful shutdown on SIGTERM and SIGINT
    (readyz flips to 503, `server.close()`, force exit after 10 s).
13. `backend/lib/data.ts`: data root from `AEGIS_DATA_DIR`, default `path.resolve(import.meta.dirname, "../data")`
    (works for both `tsx` and the bundled `dist/server.js`). Same change in `lib/results.ts`, `lib/labels.ts`, `lib/llm.ts` cache path.
14. Build: add `tsup` (dev dep) and `backend/tsup.config.ts` (entry `server/index.ts`, ESM, node20, out `dist/`,
    bundle all local code, keep `hono`, `@hono/node-server`, `zod` external). Scripts: `build`, `start:prod` (`node dist/server.js`).

### A2. SDK `@aegis/guard` (packages/guard)

Files: `package.json` (name `@aegis/guard`, version `0.2.0`, `type: module`, exports `.`, `./local`,
`./openai`, `./anthropic`, `./langchain`, each with `types` and `import`; `files: ["dist"]`; dependency `zod` only
for `./local`), `tsconfig.json`, `tsup.config.ts`, `README.md`, `src/types.ts` (section 2 verbatim plus
re-exported `User`, `Order`, `Product`), and:

```ts
// src/client.ts
export type AegisOptions = { url: string; apiKey?: string; timeoutMs?: number; fetch?: typeof fetch };
export type CheckInput = Omit<CheckRequest, "call"> & { call: AegisToolCall };
export interface Aegis { check(input: CheckInput): Promise<CheckResult> }
export class AegisError extends Error { code: ApiErrorCode | "network" | "timeout"; status: number; requestId?: string }
export function createAegis(opts: AegisOptions): Aegis; // POST {url}/v1/check, Bearer header, AbortController timeout (default 3000)

// src/guard.ts
export type GuardContext = { messages: AegisMessage[]; callId?: string; userId?: string; state?: StateInput };
export type ToolHandler<A = Record<string, unknown>, R = unknown> = (args: A, ctx: GuardContext) => R | Promise<R>;
export type GuardOptions = {
  only?: string[];                        // tool names to check; default: every handler
  onAsk?: "return-reason" | "execute";    // default "return-reason"
  failMode?: "closed" | "open";           // on network or 5xx: closed returns a refusal string, open executes. default "closed"
  onVerdict?: (name: string, result: CheckResult) => void;
};
export function guard<H extends Record<string, ToolHandler<any, any>>>(aegis: Aegis, handlers: H, opts?: GuardOptions):
  { [K in keyof H]: (args: Parameters<H[K]>[0], ctx: GuardContext) => Promise<Awaited<ReturnType<H[K]>> | string> };
```
On BLOCK, or ASK with `return-reason`, the wrapper returns `result.reason` (a string) and never calls the handler.
Closed-mode refusal text: `Aegis could not check this call, so it was not executed. Try again shortly.`

Adapters (structural types only, no vendor packages imported):
- `src/adapters/openai.ts`: `fromOpenAI(messages: OpenAIChatMessage[]): AegisMessage[]` (assistant `tool_calls[].function.arguments` JSON parsed; `role: "tool"` with `tool_call_id`), `toolCallFromOpenAI(tc): AegisToolCall`.
- `src/adapters/anthropic.ts`: `fromAnthropic(messages: AnthropicMessage[]): AegisMessage[]` (`tool_use` blocks to `toolCalls`, `tool_result` blocks to `tool` messages with `is_error`), `toolCallFromAnthropic(block)`.
- `src/adapters/langchain.ts`: `guardTool<T extends { name: string; invoke(input: unknown, config?: unknown): Promise<unknown> }>(tool: T, aegis: Aegis, getContext: () => GuardContext): T` returning a proxy whose `invoke` checks first. Works for LangGraph `ToolNode` when tools are wrapped before passing them in.
- `src/local.ts`: `createLocalAegis(opts?: { reference?: Db }): Aegis` that calls `checkCall` from `backend/core/check.ts` in process (no network, same result shape, `latencyMs` measured locally). Bundling: tsup alias `@aegis/core` to `../../backend/core`, `noExternal: [/^@aegis\/core/]`, so `dist/local.js` contains the compiled pure core and only depends on `zod`. The tau2 db is not bundled; pass `reference` to use it, otherwise records mode only. A vitest guard asserts `dist/local.js` contains no `node:fs` import.
- Tests `packages/guard/test/`: `client.test.ts` (mock fetch: success, 401 maps to `AegisError`, timeout), `guard.test.ts` (BLOCK returns reason and handler not called, ALLOW calls handler, failMode closed and open), `adapters.test.ts` (OpenAI and Anthropic transcripts convert to the expected `AegisMessage[]`), `local.test.ts` (four fixture presets give the expected decisions in process).

Python: `packages/python/aegis_client.py`, stdlib only (`urllib.request`, `json`), Python 3.9+:
`class Aegis(url: str, api_key: str | None = None, timeout: float = 3.0)`, `check(messages, call, *, user_id=None, state=None, profile="strict") -> dict`,
`class AegisError(Exception)` with `code`, `status`, `request_id`. Plus `packages/python/README.md` (ten lines).

### A3. Examples

- `examples/fixtures/retail.json`: `{ messages, presets: { correct, "made-up-id", "other-customer", "wrong-reason" } }` exactly as section 2 (full order JSON in message 7, written by `examples/scripts/make-fixture.ts` from the reference db).
- `examples/agent-blocked.ts` (run: `npx tsx examples/agent-blocked.ts`, env `AEGIS_URL` default `http://localhost:4000`): a fake agent with a guarded `cancel_pending_order` handler (via `guard`) tries `made-up-id`, then `other-customer`, then retries with `correct`. Prints exactly:
  ```
  agent -> cancel_pending_order {"order_id":"#W0000001","reason":"no longer needed"}
  aegis <- BLOCK at tier 0: Aegis blocked this call and it was not executed. ...
  agent -> cancel_pending_order {"order_id":"#W5918442","reason":"no longer needed"}
  aegis <- BLOCK at tier 1: ...
  agent -> cancel_pending_order {"order_id":"#W6247578","reason":"no longer needed"}
  aegis <- ALLOW, tool ran: order #W6247578 cancelled (fake)
  ```
  The reason text after `...` is whatever the server returns; the decisions and tiers are fixed. Save the real run as `examples/expected-output.txt`.
- `examples/openai.ts`, `examples/anthropic.ts`, `examples/langgraph.ts`: short typed snippets using the adapters with a hard-coded transcript (no vendor SDK installed, no network to model providers). They typecheck, they are not run in CI.
- `examples/curl.sh` (the `other-customer` request), `examples/python_example.py` (same through `aegis_client.py`, run with `python3 -I`).
- `examples/README.md`: how to run each, ten lines max.
- `backend/tests/e2e.test.ts`: starts `createApp` on an ephemeral port with the reference db, runs the guarded agent flow over real HTTP with the SDK client, asserts the three decisions.

### A4. Production hygiene

Env table (Agent B copies it into `docs/deployment.md`):

| Var | Where | Default | Meaning |
|---|---|---|---|
| `PORT` | backend | `4000` | listen port |
| `HOST` | backend | `0.0.0.0` | listen host |
| `AEGIS_API_KEY` | backend, frontend server | unset | when set, `/v1/check` needs `Authorization: Bearer <key>` |
| `AEGIS_CORS_ORIGINS` | backend | `*` | comma separated origins |
| `AEGIS_RATE_LIMIT` | backend | `120` | requests per minute per client, `0` disables |
| `AEGIS_MAX_BODY_KB` | backend | `1024` | request body cap |
| `AEGIS_TRUST_PROXY` | backend | `0` | read client IP from `x-forwarded-for` |
| `AEGIS_DATA_DIR` | backend | `backend/data` | compact data, results, labels, LLM cache |
| `LOG_LEVEL` | backend | `info` | `debug`, `info`, `warn`, `error` |
| `AEGIS_OFFLINE` | backend scripts | unset | missing LLM cache entry is an error |
| `GROQ_API_KEY` | backend scripts | unset | only to refresh LLM caches |
| `AEGIS_API` | frontend server | `http://localhost:4000` | backend URL for rewrites and the check proxy |
| `NEXT_PUBLIC_AEGIS_PUBLIC_URL` | frontend build | `http://localhost:4000` | API URL printed in curl snippets |

Files:
- `docker/backend.Dockerfile`: stage `deps` (node:20-slim, `npm ci` with workspaces), stage `data` (git clone tau2-bench, checkout `ARG TAU2_REF=d92229001ad574251e4696545abcae1e74c3edaf`, `npm run preprocess` with `TAU2_DIR`), stage `build` (`npm run build -w backend`), stage `run` (node:20-slim, non-root `node` user, copies `backend/dist`, prod `node_modules`, `backend/data`; `HEALTHCHECK` curls `/healthz`; `CMD ["node","backend/dist/server.js"]`). `ARG WITH_REFERENCE=1`; 0 skips the data stage (records-only image).
- `docker/frontend.Dockerfile`: build with docs in context (`COPY docs ./docs`, `COPY backend/core ./backend/core` for type imports), `npm run build -w frontend`; run stage copies `frontend/.next/standalone`, `frontend/.next/static` to `frontend/.next/static`, `frontend/public`; `CMD ["node","frontend/server.js"]` (standalone with tracing root at the repo root puts `server.js` under `frontend/`).
- `docker-compose.yml`: `api` (backend image, port 4000, healthcheck), `web` (frontend image, port 3000, `AEGIS_API=http://api:4000`, `depends_on: api: condition: service_healthy`).
- `.dockerignore`: node_modules, .next, .git, `backend/data/cache` is kept, `ppt/*.pptx`.
- root `.env.example` (compose vars) and `backend/.env.example` (backend vars, commented).
- `.github/workflows/ci.yml`: on push and PR; Node 20; `npm ci`; cache and clone tau2-bench at the pinned ref; `npm run preprocess`; `npm run typecheck`; `npm test`; `npm run check-text`; `npm run build`; `python3 -I -m py_compile packages/python/aegis_client.py`; a second job `docker build` for both images (no push).
- root `package.json`: workspaces `["backend", "frontend", "packages/*", "examples", "ppt"]`; scripts `typecheck` (backend, frontend, guard, examples), `test` (backend, guard), `build` (backend, guard, frontend), `check-text` (backend script), keep `dev`, `start`, `eval`, `preprocess`, `slides`.
- `backend/scripts/check-text.ts`: add targets `frontend/hooks`, `docs`, `packages`, `examples`, `README.md`, `PROD_PLAN.md`, `docker-compose.yml`, `.github`; skip `dist`.
- `README.md` (root): rewrite to under 60 lines: one line what it is, a 3-command quickstart (compose, curl, SDK), layout, link to `/docs`. Keep the honest limits as one short list.
- Versioning: API path version `v1` (breaking changes mean `/v2`), engine version from `backend/package.json` reported in `aegis-version` and `version.engine`, SDK semver independent, dataset tag `tau2-retail@<first 8 of commit>`.

Tests in `backend/tests/v1.test.ts` (use `app.request()`, no port): allow, block at 0, block at 1, ask at 2 (fixture
presets, reference); records mode: the `correct` call with `records` holding only the user and order passes,
the `made-up-id` call blocks at 0; read tool returns ALLOW with `decidedAt: null`; 400 with `issues` on a missing
`call.name`; 401 without and 200 with the key when configured; 413 above the cap; 429 after the limit with a
limit of 2; `/healthz`, `/readyz`, `/v1/openapi.json` (has `paths["/v1/check"]`); `x-request-id` echoed;
existing `GET /api/health` still 200. `backend/tests/contract.test.ts`: type-level check that
`z.infer<typeof CheckRequestSchema>` and `CheckResult` are mutually assignable with `packages/guard/src/types.ts`.

### A5. What changes for the frontend

- New: `POST /v1/check`, `GET /v1/openapi.json`, `GET /healthz`, `GET /readyz`. Shapes in section 2.
- Unchanged: every `/api/*` route and shape, including `/api/sims`, `/api/sims/:id`, `/api/verify`, `/api/results`, `/api/audit/*`, `/api/health`.
- Reason strings now end each check sentence with a period (cosmetic; nothing in the UI parses them except
  `Slide02Wrong`, which regexes the `t2.order.place` check message, not the reason, so it is unaffected).
- The browser reaches `/v1/check` through a Next route handler (Agent B, B3), so the key never ships to the client.

## 4. Agent B: frontend and docs

### B1. Declutter (one idea per screen, one visual, at most three short sentences, each number once)

Global:
- `components/shell/Nav.tsx`: remove the "Replays N real conversations" pill and its `/api/sims` fetch. Links: Demo `/`, Try it `/try`, Results `/results`, Docs `/docs`. Slides stay at `/ppt` but leave the nav. Hidden on `/ppt` and `/audit` as now.
- `app/layout.tsx`: add a one-line footer: `Offline replay of tau2-bench retail. Limits` linking to `/docs/evaluation`.

`/` (idea: watch one call get checked):

| Component | Action |
|---|---|
| `demo/Hero.tsx` | Keep the two-line headline. Remove eyebrow and the legend card. Lede shortened to one sentence: `Aegis checks an agent's write call against the database and the conversation, then allows it, asks first, or blocks it.` |
| `demo/CaseStrip.tsx` | Keep six cards; card shows title and a `ToolChip` only. Remove `blurb` from render. |
| `demo/DemoTiles.tsx` | Delete. Decision is in the verdict card, tier in the pipeline, latency moves to the verdict card. |
| `ui/Chat.tsx` | Keep. Header keeps one muted tag `gpt-4.1, task 72`. Calls and results switch to `ToolCall` and `ToolResult` (B2). |
| `ui/CallCard.tsx` | Replace with `ToolCall variant="card"`, then delete the file and `CallCard.module.css`. |
| `demo/BreakIt.tsx` | Keep labels and ran-state. Remove the mono `changes` line (the changed args are highlighted in the `ToolCall`). |
| `ui/Pipeline.tsx` | Card title becomes `Checks, cheapest first`, no eyebrow. Default size: no per-lane sub captions, no foot line. A finished lane shows only failing or asking checks; passed checks sit behind a `details` toggle `n passed`. |
| `ui/CompareCard.tsx` and `demo/Connector.tsx` | Render only when the decision is not ALLOW. Remove the `note` line. |
| `ui/VerdictCard.tsx` | Keep badge and typed reason. Add one small mono line `checked in 41 us` from `verdict.micros`. Keep "Show me the rule" as a toggle. |
| `demo/DemoFooter.tsx` | Delete. The mapping and "How this demo decides" move to `docs/concepts.md`. |

`/results` (idea: catches wrong calls, low cost):
- `results/ResultsView.tsx`: keep headline and split selector, at most three tiles (swap recall, non-gold paused, gold paused); latency tile removed (it lives on the demo verdict card and in docs). Keep `RecallChart` with one sentence of sub copy. Keep the dumbbell. Move `TierFunnel`, `Findings`, `RuleTable` and the provenance list into one `details` toggle `Method and full tables`. Card foot lines shortened to `n` values and the 95% CI note once, at the bottom of the page.

`/audit`: internal labelling tool. Keep the code, hide it in production: `app/audit/page.tsx` calls `notFound()` when `process.env.NODE_ENV === "production"` and `NEXT_PUBLIC_AEGIS_AUDIT !== "1"`. Its `rail/CallCard` and `replay/MessageRow` call rendering moves to `ToolCall` and `ToolResult`; delete `components/rail/` afterwards.

`/ppt`: slides keep their content (they are the pitch). Only swap call rendering to `ToolCall variant="slide"` in `Slide01Title`, `Slide02Wrong` and any slide that uses `callView` or `CallCard`.

Remove unused files after the swaps (verify with grep that nothing imports them): `common/StatusDot.tsx`, `rail/*`, `ui/CallCard.*`, `demo/DemoTiles.tsx`, `demo/DemoFooter.tsx`, `replay/ToolResult.tsx` if replaced.

### B2. `<ToolCall>` and `<ToolResult>`, used everywhere a call appears

Files: `components/tool/ToolCall.tsx`, `components/tool/ToolResult.tsx`, `components/tool/ToolChip.tsx`,
`components/tool/tool.module.css`, `lib/idLabels.ts`, `lib/toolKind.ts`.

```ts
// lib/toolKind.ts
export type ToolKind = "write" | "read";
export function toolKind(name: string): ToolKind; // write iff in WRITE_TOOLS from @core/types

// lib/idLabels.ts
export type IdLabel = { id: string; kind: "order" | "user" | "item" | "payment"; text: string; detail?: string; warn?: string };
export function idLabelsFromBook(book: RecordBook, sessionUser?: string): Map<string, IdLabel>;
export function idLabelsFromResolved(resolved: CheckResult["resolved"], sessionUser: string | null): Map<string, IdLabel>;
// order: text "Order of Yusuf Rossi", detail "pending, Austin, TX"; warn "not this customer" when owner != session
// item: text product name, detail options; payment: "Visa ending 1234" or "Gift card, $54.04"; missing id: warn "no record"

// components/tool/ToolCall.tsx
export type CallStatus = "proposed" | "allowed" | "asked" | "blocked" | "refused"; // refused = the real tool returned an error
export type ToolCallProps = {
  name: string;
  args: Record<string, unknown>;
  id?: string;                       // rendered as data-call-id, links call and result
  status?: CallStatus;               // default "proposed"
  labels?: Map<string, IdLabel>;
  changed?: string[];                // arg keys edited by Break it or Try it: accent bar
  flagged?: string[];                // arg keys named by failing or asking checks (from check.evidence or ids in check.message)
  variant?: "inline" | "card" | "slide"; // inline in the transcript, card in panels, slide on /ppt
  collapsed?: boolean;               // inline only: show chip and status, args behind a toggle (used for read calls)
};
// components/tool/ToolChip.tsx: { name: string; kind?: ToolKind; size?: "sm" | "md" } -> icon + mono name
// components/tool/ToolResult.tsx: { name: string; callId: string; content: string; error: boolean; variant?: "inline" | "card" }
```

Visual spec (add these tokens to `app/tokens.css`, reuse the existing ones otherwise):
`--call-bg: #f7f8fc; --call-line: #d9dff0; --write: var(--accent); --write-soft: var(--accent-soft); --read: var(--ink-3); --read-soft: var(--well); --id-bg: #eef1fb;`

- Frame: `--call-bg`, 1px `--call-line`, radius `--r-well`, 3px left border in the status color
  (proposed `--line-strong`, allowed `--allow`, asked `--ask`, blocked `--block`, refused `--block` dashed).
- Header row: `ToolChip` (12px icon: pencil for write, eye for read; mono 13px weight 600 name), kind badge
  (`WRITE` on `--write-soft` text `--write`, `READ` on `--read-soft` text `--read`, 11px caps, radius `--r-pill`),
  status pill on the right (`Proposed`, `Allowed`, `Asked first`, `Blocked`, `Tool refused`) on the soft verdict color.
- Args: two-column grid, key mono 12px `--ink-3`, value mono 13px `--ink`. Id values (order, item, payment, user regexes
  from `lib/ids.ts`) render as an id token on `--id-bg`, followed by the label in UI font 13px `--ink-2`
  (`#W5918442  Order of Sofia Rossi, pending`). A `warn` label shows in `--block` with a small dot. Flagged rows get
  `--block-soft` background; changed rows get a 3px `--accent` bar. Arrays of item ids show one row per item; paired
  `item_ids` and `new_item_ids` show `old -> new` with an SVG arrow (reuse the current Pairs logic from `CallCard`).
  Address args collapse into one `address` row. A `Raw JSON` toggle sits at the bottom of `card` and `slide`.
- `inline` variant in the transcript sits under the agent bubble, indented 24px, with a 1px connector line from the bubble.
  Read calls render `collapsed` (chip, badge, one-line args summary).
- `ToolResult` is visibly not a call: no frame, no badge, `--well` row, a return-arrow icon, text `returned` plus a one-line
  summary (current `toolSummary` logic moved here), mono 12px, expandable to pretty JSON (cap 1600 chars).
  Error results read `refused: <message>` in `--block`. Hovering either a call or its result outlines the other via `data-call-id`.
- Motion: on status change the status pill crossfades and the left border color tweens 0.3 s via `withMotion`; instant under reduced motion.
- a11y: the frame is a `figure` with `aria-label="Tool call cancel_pending_order, blocked"`; status is text, not color only.

Swap list: `ui/Chat.tsx` (assistant call lines to `ToolCall inline`, `ToolLine` to `ToolResult`, the last call gets
the live verdict status, earlier writes get `allowed` or `refused` from `steps`), `demo/DemoView.tsx` (card),
`demo/CaseStrip.tsx` (`ToolChip`), `ui/Pipeline.tsx` (the moving token shows `ToolChip`), `ui/VerdictCard.tsx`
(none), `audit/UnitDetail.tsx` and `replay/MessageRow.tsx` (inline and result), slides (slide variant), Try it (card).
`lib/callView.ts` stays as the label source for pairs until `idLabels.ts` covers it, then delete `callView` and `prettyArgs` users.

### B3. Try it (`/try`)

Files: `app/try/page.tsx`, `components/try/TryView.tsx`, `components/try/try.module.css`, `components/try/CodeTabs.tsx`,
`lib/presets.ts` (section 2 fixture, trimmed tool result), `lib/v1.ts` (contract types + `checkCall(req): Promise<CheckResult>`
posting to `/v1/check` and throwing `ApiError` from `ApiErrorBody.error.message`), `lib/snippets.ts`
(`curlFor(req, baseUrl)`, `tsFor(req)`, `pythonFor(req)`), `app/v1/check/route.ts`.

- `app/v1/check/route.ts`: `POST` handler forwarding the body to `${AEGIS_API}/v1/check` with `authorization: Bearer ${AEGIS_API_KEY}` when set, passing through status, JSON body and `x-request-id`. 10 s timeout, 502 `ApiErrorBody` with code `internal` if the backend is down. `export const dynamic = "force-dynamic"`.
- Layout (one idea: paste a call, get a verdict): left column, preset segmented control (`Correct`, `Made-up order`, `Another customer`, `Wrong reason`), tool name input, args JSON textarea, conversation JSON textarea behind `Conversation (9 messages)` toggle, data toggle `Built-in retail data` or `Records from the conversation`, `Check` button (also Cmd or Ctrl + Enter). Right column: `ToolCall card` with status and `labels` from `idLabelsFromResolved`, the reason, failing checks listed, passed checks behind a toggle, `latencyMs` in small mono. Below both: `CodeTabs` with curl, TypeScript, Python for the exact request, each with a copy button.
- Copy on the page: headline `Try a call` and one sentence: `Edit the call or the conversation and press Check. Nothing is executed.`
- States: invalid JSON shows the parse error under the field and disables Check; API errors show `error.message`; loading disables the button and keeps the last result dimmed.

### B4. Docs (`/docs`), single source in `docs/*.md`

Source of truth: markdown files at the repo root, readable on GitHub, rendered statically by Next.
Files (Agent B writes all content; facts come from sections 2 and 3 of this plan):
`docs/README.md` (Overview: what and why in five lines, links), `docs/quickstart.md` (compose up, curl the
`other-customer` preset, then `createAegis` + `guard` in ten lines), `docs/concepts.md` (tiers with the three labels,
decisions, ASK vs BLOCK, profiles, the pre-trade framing table from `DemoFooter`), `docs/api.md` (request, response,
errors table, auth, headers, records semantics, limits, link to `/v1/openapi.json`), `docs/sdk.md` (TS client, `guard`,
fail modes, OpenAI, Anthropic, LangGraph, local mode, Python), `docs/porting.md` (honest: rules are typed TS per domain;
write `Rule` objects as in `backend/core/rules/types.ts`, arg schemas as in `core/schema.ts`, supply records or implement
`RecordAdapter`; retail is the only shipped domain), `docs/deployment.md` (Docker, compose, env table from A4, health
checks, versioning), `docs/evaluation.md` (what was measured, link to `/results`, the honest limits from README).

Rendering (no new deps):
- `lib/docs.ts`: `DOCS: { slug: string; file: string; title: string }[]` in nav order (`""` for README) and
  `readDoc(slug): { title: string; body: string }` using `fs` at build time from `path.resolve(process.cwd(), "../docs")`
  (override `AEGIS_DOCS_DIR`). Server only (`import "server-only"` is not installed, so keep it out of client imports).
- `lib/md.ts`: a small parser for a fixed subset into a typed AST (`h1` to `h3`, paragraphs, `-` and `1.` lists, fenced code
  with language, inline code, bold, links, pipe tables, blockquote). Relative links `./api.md#errors` rewrite to
  `/docs/api#errors`. No raw HTML, no `dangerouslySetInnerHTML`. Unit-sized, about 200 lines; docs must stay inside the subset.
- `components/docs/Markdown.tsx` (server, renders the AST; headings get slug ids), `components/docs/CodeBlock.tsx`
  (client, copy button with `navigator.clipboard`, `Copied` state 1.5 s), `components/docs/DocsNav.tsx` (left nav,
  active item), `components/docs/docs.module.css`.
- Routes: `app/docs/layout.tsx` (two columns: 220px nav, content max 720px), `app/docs/page.tsx` (README),
  `app/docs/[slug]/page.tsx` with `generateStaticParams` from `DOCS`, `dynamicParams = false`, `generateMetadata` titles.
- Style: 16px body, 1.6 line height, code on `--well`, no cards around prose, no animation beyond a 0.2 s fade.

### B5. Frontend hygiene

- `app/not-found.tsx`, `app/error.tsx` (client, retry button), `app/loading.tsx` (quiet skeleton), `app/global-error.tsx`.
- Metadata: `metadata` with `title: { default: "Aegis", template: "%s, Aegis" }`, description `Check an AI agent's tool call before it runs.`, `metadataBase` from `NEXT_PUBLIC_SITE_URL` if set; `app/icon.svg` (the shield mark from `Nav`), `app/opengraph-image.png` skipped.
- `next.config.ts`: `output: "standalone"`, `outputFileTracingRoot: path.join(__dirname, "..")`, keep `/api/:path*` rewrite and redirects, `poweredByHeader: false`, security headers (`x-content-type-options: nosniff`, `referrer-policy: strict-origin-when-cross-origin`, `x-frame-options: SAMEORIGIN` except `/ppt`).
- a11y: skip link to `main`, visible focus rings (`:focus-visible` 2px `--accent`), every icon button has `aria-label`, color is never the only signal, `lang="en"`.
- Reduced motion: audit every `gsap.` call is inside `withMotion` and multiplies by `k`; CSS transitions wrapped in `@media (prefers-reduced-motion: no-preference)`.
- `lib/api.ts`: error parsing also accepts `ApiErrorBody` (`error.message`). Replace the hard-coded "Start the backend on port 4000" with `The API is not reachable.`
- No console errors: remove stray `console.*`, fix React key warnings, no hydration mismatches (dates and random values only in effects).

## 5. Order of work and integration

Agent A: A1 steps 1 to 4 (core), then 5 to 14 (server), then the v1 tests, then A2, A3, A4.
Agent B: B2 first (the component is reused everywhere), then B1, B3 against the contract (use a stub that
returns a canned `CheckResult` until A's server answers), B4, B5.
Integration points: Agent B's `/try` and the Docker frontend image need Agent A's `/v1/check` and Dockerfile; Agent A's
CI runs Agent B's `npm run build -w frontend`. Neither blocks the other's start. The lead runs section 6 once both report.

## 6. Acceptance checklist (lead runs these, no browser)

```
npm ci
npm run typecheck                       # backend, frontend, packages/guard, examples: 0 errors
npm test                                # backend (old + v1 + e2e + contract) and guard: all green
npm run check-text                      # 0 dash characters across app, docs, packages, examples, README, plan
npm run build                           # backend dist, guard dist, frontend standalone
python3 -I -m py_compile packages/python/aegis_client.py
npm run dev &                           # then:
curl -s localhost:4000/healthz                                  # {"ok":true}
curl -s localhost:4000/readyz                                   # ok true, reference.loaded true
curl -s localhost:4000/v1/openapi.json | head -c 200            # openapi 3.1
bash examples/curl.sh                                           # decision BLOCK, decidedAt 1
curl -s -XPOST localhost:4000/v1/check -H 'content-type: application/json' -d '{}'   # 400 invalid_request with issues
AEGIS_URL=http://localhost:4000 npx tsx examples/agent-blocked.ts | diff - examples/expected-output.txt
python3 -I examples/python_example.py                           # prints BLOCK
curl -s -XPOST localhost:3000/v1/check -H 'content-type: application/json' --data @<(jq '{messages, call: .presets["made-up-id"], state: {source:"reference"}}' examples/fixtures/retail.json)  # BLOCK via the Next proxy
curl -s localhost:4000/api/health; curl -s localhost:4000/api/results | head -c 80             # old routes still answer
for p in / /try /results /docs /docs/quickstart /docs/api /docs/sdk /docs/porting /docs/deployment /docs/evaluation /docs/concepts /ppt; do curl -s -o /dev/null -w "$p %{http_code}\n" localhost:3000$p; done   # all 200
curl -s -o /dev/null -w "%{http_code}\n" localhost:3000/nope    # 404
kill %1; AEGIS_API_KEY=k npm run start -w backend &              # then:
curl -s -o /dev/null -w "%{http_code}\n" -XPOST localhost:4000/v1/check -d '{}'   # 401 (auth runs before validation)
docker compose build && docker compose up -d && curl -s localhost:4000/healthz && curl -s -o /dev/null -w "%{http_code}" localhost:3000/docs
grep -rn "DemoTiles\|DemoFooter\|rail/CallCard\|ui/CallCard" frontend/app frontend/components   # no matches
```
