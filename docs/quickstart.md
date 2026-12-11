# Quickstart

## Run the server

```bash
docker compose up --build
```

The API listens on port 4000 and the site on port 3000. Check that it is ready:

```bash
curl -s localhost:4000/readyz
```

## Block a call

This request asks to cancel an order that belongs to another customer. The conversation is in `examples/fixtures/retail.json`.

```bash
bash examples/curl.sh
```

The response has `"decision": "BLOCK"` and `"decidedAt": 1`. The `reason` field is written for the agent. Return it as the tool result and the agent can retry.

## Guard a tool in TypeScript

```ts
import { createAegis, guard } from "@aegis/guard";

const aegis = createAegis({ url: "http://localhost:4000", apiKey: process.env.AEGIS_API_KEY });

const tools = guard(aegis, {
  cancel_pending_order: async (args) => cancelOrder(args),
});

// ctx.messages is the conversation so far
const out = await tools.cancel_pending_order({ order_id: "#W0000001", reason: "no longer needed" }, { messages });
```

On BLOCK, or ASK, `out` is the reason string and your handler never runs. On ALLOW, the handler runs and `out` is its result.

You can also try the same call in the browser on the [Try it page](/try).

## Next

- [Concepts](./concepts.md) explains the three decisions.
- [API reference](./api.md) lists every field.
