# API reference

Base URL: `http://localhost:4000`. The machine-readable spec is at `GET /v1/openapi.json`.

## POST /v1/check

Checks one tool call. Send the conversation so far and the call the agent wants to make.

```json
{
  "messages": [
    { "role": "user", "content": "Cancel order #W6247578, I no longer need it." }
  ],
  "call": { "name": "cancel_pending_order", "args": { "order_id": "#W6247578", "reason": "no longer needed" } },
  "state": { "source": "reference" }
}
```

### Request fields

| Field | Type | Notes |
|---|---|---|
| `messages` | array | The conversation before the call. User, assistant and tool messages. |
| `call` | object | `name`, `args` and an optional `id`. |
| `userId` | string | The signed-in customer. If absent, it is read from `find_user_id_*` results. |
| `state` | object | Where records come from. Default is `{ "source": "records" }`. |
| `profile` | string | `strict` (default) or `benchmark`. |
| `domain` | string | Reserved. Only `retail` today. |

An assistant message that carries `call.id` at the end of `messages` is dropped, so you can send the transcript as is.

### Messages

- `{ "role": "user", "content": string }`
- `{ "role": "assistant", "content"?: string, "toolCalls"?: [{ "id", "name", "args" }] }`
- `{ "role": "tool", "toolCallId": string, "content": string, "error"?: boolean }`

### Response

| Field | Meaning |
|---|---|
| `id` | `chk_` plus the request id. |
| `decision` | `ALLOW`, `ASK` or `BLOCK`. |
| `reason` | Text for the agent. `null` on ALLOW. |
| `call` | `name` and `kind` (`write`, `read` or `unknown`). |
| `decidedAt` | Tier that decided, 0 to 2. `null` when the call was not checked. |
| `tiers` | Outcome per tier: `pass`, `ask`, `fail` or `not_run`. |
| `checks` | Each check with `id`, `tier`, `status`, `label`, `message` and optional `policy` and `evidence`. |
| `resolved` | Database attributes of every id in the call, as the checker saw them. |
| `sessionUser` | The customer the checker used, or `null`. |
| `latencyMs` | Server time for the request. |
| `checkMicros` | Time of the check itself. |
| `version` | `api`, `engine` and `dataset`, for example `tau2-retail@d9222900`. |

## Records

The checker compares the call with database rows. There are two sources.

- `{ "source": "records" }` is the default. The state is the records found in JSON tool results in `messages`, plus any `records` in the request. Request records win.
- `{ "source": "reference" }` uses the built-in tau2 retail database. Earlier accepted writes in `messages` are replayed on top.

With `records`, the rows are treated as the current state. Earlier writes are not replayed. An id with no record is treated as nonexistent, so the call is blocked at tier 0. Only objects that pass the `Order`, `User` or `Product` schema are used. Partial objects are ignored.

We recommend sending `records` for every order, user and product the call touches, read from your own database at check time.

## Errors

Errors use one shape:

```json
{ "error": { "code": "invalid_request", "message": "call.name is required", "issues": [{ "path": "call.name", "message": "Required" }] }, "requestId": "..." }
```

| Status | Code | Meaning |
|---|---|---|
| 400 | `invalid_request` | The body failed validation. See `issues`. |
| 401 | `unauthorized` | Missing or wrong bearer token. |
| 404 | `not_found` | Unknown route. |
| 413 | `payload_too_large` | The body is over the size cap. |
| 429 | `rate_limited` | Too many requests. Wait for `retry-after`. |
| 500 | `internal` | Server error. Quote the `requestId`. |

## Auth

When the server has `AEGIS_API_KEY` set, send `Authorization: Bearer <key>` on `/v1/check`. Auth runs before validation. Do not call the API with a key from the browser. Use your own server.

## Headers

Every response has `x-request-id`, echoed if you sent one, and `aegis-version` with the engine version.

## Limits

- 500 messages per request.
- 100,000 characters per message.
- 64 keys in `call.args`.
- Body size is capped by `AEGIS_MAX_BODY_KB`, 1024 by default.
- Rate limit is `AEGIS_RATE_LIMIT` requests per minute per client, 120 by default.

## Other endpoints

| Method and path | Response |
|---|---|
| `GET /v1/openapi.json` | OpenAPI 3.1 document. |
| `GET /healthz` | `{ "ok": true }` |
| `GET /readyz` | `{ "ok": true, "reference": { "loaded": true, "dataset": "tau2-retail@d9222900" } }`, or 503 while shutting down. |

The `/api/*` routes serve the demo and keep their own error shape, `{ "error": string }`.
