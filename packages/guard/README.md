# @aegis/guard

Check an AI agent's tool call before it runs. The client talks to an Aegis server over HTTP.

```ts
import { createAegis, guard } from "@aegis/guard";

const aegis = createAegis({ url: "http://localhost:4000", apiKey: process.env.AEGIS_API_KEY });
const tools = guard(aegis, { cancel_pending_order: async (args) => cancel(args) });

// Returns the reason string when the call is blocked or needs a question to the user.
const out = await tools.cancel_pending_order(args, { messages, callId: "c3" });
```

- `createAegis({ url, apiKey?, timeoutMs?, fetch? })` posts to `/v1/check`.
- `guard(aegis, handlers, { only, onAsk, failMode, onVerdict })` wraps handlers. Default `failMode` is `closed`.
- Adapters: `@aegis/guard/openai`, `/anthropic`, `/langchain` convert vendor messages. No vendor package is imported.
- `@aegis/guard/local` runs the checker in process. Only `zod` is needed. Pass `reference` to use the tau2 database.

Send `records` for every order, user and product the call touches. See `/docs` for the API.
