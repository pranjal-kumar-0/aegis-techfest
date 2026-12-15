# Aegis

Aegis checks an AI agent's write tool call against the database and the conversation before it runs.
It answers ALLOW, ASK (confirm with the user first) or BLOCK, with a reason the agent can act on.
Built for Problem 9, Perceptron Hackathon 2026. Team teamMeowMan().

## Quickstart

```
docker compose up --build                       # api on :4000, site on :3000
bash examples/curl.sh                           # a BLOCK, decided at tier 1
npx tsx examples/agent-blocked.ts               # guarded agent: two blocks, then the correct call
```

Without Docker: `npm install`, clone tau2-bench (see below), `npm run preprocess`, then `npm run dev`.
In code, use the SDK in `packages/guard` (`createAegis`, `guard`) or the Python client in `packages/python`.

## Layout

```
backend/     core checker (pure TS), HTTP API (Hono, port 4000), evaluation scripts, tests
frontend/    Next.js site (port 3000): demo, /try, /results, /benchmarks, /ppt, /docs
docs/        markdown docs, rendered at /docs
packages/    guard (TypeScript SDK, @aegis/guard) and python (stdlib client)
examples/    runnable examples and the shared fixture
docker/      Dockerfiles; docker-compose.yml at the root
ppt/         offline .pptx export of the slides
```

## Setup

```
npm install
cp backend/.env.example backend/.env
git clone https://github.com/sierra-research/tau2-bench ../vendor/tau2-bench
npm run preprocess        # builds backend/data/compact; set TAU2_DIR to use another path
npm run eval              # every number on the site, about 10 seconds
npm test && npm run typecheck && npm run check-text
```

No API key is needed for any of this. Model answers used in the evaluation are cached in `backend/data/cache/llm`, so every number replays offline.

Round 3 (hand-checked failures and the model-reader test), also offline:

```
npm run eval:real -w backend && npm run eval:clean -w backend
npm run eval:adjudicated -w backend          # scores Aegis on the labels in backend/data/labels/adjudication
AEGIS_OFFLINE=1 AEGIS_FRAME_MODEL=claude-haiku-5-5 npx tsx backend/scripts/adjudicate-llm.ts   # word patterns vs Claude Haiku reader
```

Only fetching new model answers needs a key, set in `backend/.env`: `ANTHROPIC_API_KEY` for Claude models (`AEGIS_FRAME_MODEL=claude-haiku-5-5 npx tsx backend/scripts/fetch-frames.ts`) or `GROQ_API_KEY` for the Qwen reader (`REAL_FETCH=1 npm run eval:real -w backend`). To rebuild the review case files: `npm run adjudicate:export -w backend`. It rewrites `cases/`, `manifest.json` and `key.json` and keeps the labels; the labels only stay valid if the benchmark data has not changed.

## Claim

**Round 3 headline.** The benchmark calls 307 runs a wrong write. We read every one, blind to Aegis: 176 are real agent mistakes, 105 are the simulated customer breaking its own script, 26 are fine. Aegis stops 56.8% (95% interval 44 to 69) of the real mistakes before they run, 48.4% (25 to 73) on the 40 held-out tasks. The cost is an unneeded question on about 10% of passing runs; another 6% are blocked by policy rules where the benchmark's own expected action breaks the written policy. Labels are by Claude models to a written guide, not by people; a second pass agreed with kappa 0.79. Details in docs/evaluation.md, "Hand adjudicated real failures". The numbers below are the earlier view against the benchmark's raw labels.

Turning written policy into tool-call rules is close to solved. The remaining risk is a write that is valid under policy but is not what the customer asked for. Aegis checks every write against the customer's own quoted words, and on 1,824 real tau2 runs we measure how much of that it catches and what it costs in false asks.

Of those runs, 500 fail. On the 79 tasks not changed in Amazon's corrected tau2 file (plus two more dropped, 105 and 64), 141 runs have a write that differs from the benchmark's gold action. Aegis flags about 32.6% of those (95% interval 19 to 49) and misses about 67%, and 15.7% (10 to 22) of passing runs have at least one ASK or BLOCK. On all 114 tasks, 307 runs have such a write: Aegis flags about 41.4% (30 to 52), 7 runs by rules and 120 by the intent check, and 17.7% (12 to 23) of passing runs are flagged. On cleaner tasks the catch rate is lower than on all tasks, but the intervals overlap. The clean set comes from diffing our task file against Amazon's by task id; FIXES.md numbers differ from ours and we did not read each change. Rules were tuned on the 74 train tasks only; on the 40 held-out test tasks the catch is 35.6% (20 to 55) with 21.5% (11 to 32) of passing runs flagged (round 1 left test at 29.7%). Rules add almost nothing on real failures; the catch comes from the intent check, and false flags are the cost. Numbers are rewritten by `npm run eval:real` and shown at /benchmarks. `npm run eval:clean` adds the clean-task view and recall with the false-flag rate on passing runs held fixed (all tasks: 20.2% (0 to 38) of wrong-write runs at 5%, 32.2% (21 to 43) at 10%; on the 40 test tasks 3.0% and 22.8%, with wide intervals).

## Prior work

ScopeBlind replayed the same 1,824 published runs through a pre-execution Cedar gate and also found the address change after item change gap (github.com/ScopeBlind/benchmark-replays). Our T0 and T1 checks, replay and address gap reproduce and extend that work. Policy to rules compilers exist (NOMOS arXiv 2610.11030, IBM ToolGuard arXiv 2507.16459, AWS AgentCore Policy with Cedar), PolicyGuard returns fixes to the agent (arXiv 2606.29225) and CaMeL does proper taint tracking (arXiv 2503.18813). What we add: the intent check (a model only reads the customer's words into quotes, code drops any quote not in the chat, code decides), the measurement on real failures, two further tool gaps (ownership not checked, identity exchanges accepted; we did not find these reported) and an open TypeScript implementation with an API and SDK.

## Honest limits

- Real-failure result: "wrong" means a write that differs from the benchmark's expected action. Gold is not always right and the runs are not hand labelled. The headline uses the word-matching reader because the language model replay is only partly cached. About 67% of wrong-write runs are missed on the clean tasks (about 59% on all tasks), and 15% to 18% of passing runs get an ASK or BLOCK.
- Misses are mostly a wrong tool, wrong order, wrong variant of the right product, partial or extra items, and wrong payment method.
- Evaluated offline by replaying 1,824 recorded tau2-bench retail conversations. No claim about task success.
- "Gold" is the benchmark's expected action. Gold-matching calls include policy violations.
- Mutations are synthetic. They are not hallucinations and do not show how often real agents err.
- Retail is the only shipped domain. Rules are typed TypeScript per domain.
- The API reads records you send. A server-side adapter is an extension point, not shipped.
- The language-model reader runs through Groq with a disk cache, not a local model.
