# Aegis

Aegis checks an AI agent's write call before it runs. It reads the call, the conversation and the database records, then returns one of three decisions.

- **ALLOW**: the call can run.
- **ASK**: the agent should confirm with the customer first.
- **BLOCK**: the call is wrong. The reason goes back to the agent, which can fix it and retry.

Every check is plain code. No model is called at check time. A typical check takes microseconds.

Aegis is stateless. You send the conversation and the call to `POST /v1/check` and get a verdict back. Nothing is executed and nothing is stored.

## Where to go next

- [Quickstart](./quickstart.md): run the server and block your first call.
- [Concepts](./concepts.md): tiers, decisions and profiles.
- [API reference](./api.md): request, response and errors.
- [SDK](./sdk.md): TypeScript client, `guard` wrapper, adapters and Python.
- [Policy studio](./policy-studio.md): draft rules from the policy text and review them.
- [Porting](./porting.md): what it takes to cover another domain.
- [Deployment](./deployment.md): Docker, environment variables and health checks.
- [Evaluation and limits](./evaluation.md): what was measured and what was not.
