# SDK

The TypeScript SDK is `@aegis/guard`. A stdlib Python client is in `packages/python`.

## Client

```ts
import { createAegis } from "@aegis/guard";

const aegis = createAegis({ url: "http://localhost:4000", apiKey: process.env.AEGIS_API_KEY, timeoutMs: 3000 });

const result = await aegis.check({ messages, call: { name: "cancel_pending_order", args } });
console.log(result.decision, result.reason);
```

`check` posts to `/v1/check`. Failures throw `AegisError` with `code`, `status` and `requestId`. The code is an API error code, `network` or `timeout`.

## guard

`guard` wraps your tool handlers. Each wrapped handler checks the call first.

```ts
import { guard } from "@aegis/guard";

const tools = guard(aegis, { cancel_pending_order: cancelOrder }, { only: ["cancel_pending_order"] });
const out = await tools.cancel_pending_order(args, { messages, userId });
```

On BLOCK, or on ASK with the default setting, the wrapper returns `result.reason` as a string. The handler is never called. Hand that string back to the model as the tool result.

### Options

| Option | Default | Meaning |
|---|---|---|
| `only` | every handler | Tool names to check. |
| `onAsk` | `return-reason` | `execute` runs the handler on ASK. |
| `failMode` | `closed` | What to do on a network error or a 5xx. |
| `onVerdict` | none | Called with the tool name and the full result. |

## Fail modes

- `closed` returns `Aegis could not check this call, so it was not executed. Try again shortly.` and skips the handler.
- `open` runs the handler anyway.

Pick `closed` for actions that move money or data.

## OpenAI

```ts
import { fromOpenAI, toolCallFromOpenAI } from "@aegis/guard/openai";

const messages = fromOpenAI(chatMessages);
const call = toolCallFromOpenAI(toolCall);
const result = await aegis.check({ messages, call });
```

## Anthropic

```ts
import { fromAnthropic, toolCallFromAnthropic } from "@aegis/guard/anthropic";

const messages = fromAnthropic(history);
const call = toolCallFromAnthropic(toolUseBlock);
```

## LangGraph

```ts
import { guardTool } from "@aegis/guard/langchain";

const safe = guardTool(cancelOrderTool, aegis, () => ({ messages: currentMessages() }));
```

Wrap the tools before you pass them to `ToolNode`.

## Local mode

`@aegis/guard/local` runs the same checker in process. It makes no network call.

```ts
import { createLocalAegis } from "@aegis/guard/local";

const aegis = createLocalAegis();
```

Without a `reference` database, local mode works in records mode only. Send `records` with each call.

## Python

```python
from aegis_client import Aegis

aegis = Aegis("http://localhost:4000", api_key=None, timeout=3.0)
result = aegis.check(messages, {"name": "cancel_pending_order", "args": args}, state={"source": "reference"})
print(result["decision"])
```

Errors raise `AegisError` with `code`, `status` and `request_id`. The client needs Python 3.9 or later and no packages.
