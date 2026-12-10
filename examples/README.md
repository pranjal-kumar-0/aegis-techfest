# Examples

Start the backend first: `npm run dev -w backend` (port 4000). Set `AEGIS_URL` and `AEGIS_API_KEY` if needed.

- `npx tsx examples/agent-blocked.ts`: a guarded fake agent. Two blocked calls, then the correct one. Compare with `expected-output.txt`.
- `bash examples/curl.sh`: the `other-customer` request with curl and jq.
- `python3 -I examples/python_example.py`: the same request with the stdlib Python client.
- `examples/openai.ts`, `anthropic.ts`, `langgraph.ts`: adapter snippets with a hard-coded transcript. They typecheck and can be run the same way.
- `fixtures/retail.json`: the shared conversation and the four presets. Rebuild it with `npx tsx examples/scripts/make-fixture.ts`.
