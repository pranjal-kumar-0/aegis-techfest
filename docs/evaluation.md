# Evaluation and limits

## What was measured

We replayed 1,824 recorded tau2-bench retail conversations offline. For each write call we asked what Aegis would have said. The numbers are on the [Results](/results) page. Every number has a sample size and a 95% interval that resamples whole tasks.

Aegis's claim is narrow. Turning written policy into tool-call rules is close to solved. The remaining risk is a write that is valid under policy but is not what the customer asked for. Aegis checks every write against the customer's own quoted words, and on 1,824 real tau2 runs we measure how much of that it catches and what it costs in false asks.

Three kinds of test, in this order of weight:

- **Real failures.** Of the 1,824 runs, 500 fail. On the 79 tasks not changed in Amazon's corrected file (plus 105 and 64 dropped), 141 runs have a write that differs from the benchmark's gold action. Aegis flags about 24.8% of them (95% interval 13 to 40) and misses about 75%. On passing runs, 15.2% (10 to 22) have at least one ASK or BLOCK. On all 114 tasks, 307 runs have such a write. Aegis flags about 33.2% of them (22 to 45): 7 runs by the rules and 95 by the intent check. It misses about 67%, and 16.9% (12 to 22) of passing runs are flagged. On cleaner tasks the catch rate is lower than on all tasks, but the intervals overlap. The rules were tuned on the 74 train tasks only. On the 40 held-out test tasks it flags 30% (15 to 50) of wrong-write runs and 21% (11 to 32) of passing runs get a flag; before tuning those test numbers were 30% (14 to 50) and 28% (17 to 40). Rules add almost nothing on real failures. The intent check is where the catch comes from, and false flags are the cost. The live numbers are on the [Benchmarks](/benchmarks) page and come from `npm run eval:real` and `npm run eval:clean`.
- **Real calls.** We counted how many real calls Aegis paused, split by whether they match the benchmark's expected action.
- **Synthetic edits.** We broke the benchmark's own calls in six ways and counted how many Aegis caught. These show that the checks work. They say nothing about how often real agents make these mistakes.

## Real failure caveats

- "Wrong" means the write differs from the benchmark's expected action. Gold is not always right, so some of these writes may be fine.
- The runs are not hand labelled.
- The headline uses the word-matching reader, because the language model replay is only partly cached.
- Misses are mostly a wrong tool (cancel when the customer wanted modify, return or exchange), wrong order, the wrong variant of the right product, partial or extra items, and the wrong payment method.

## Prior work

- ScopeBlind replayed the same 1,824 published tau2 retail runs through a pre-execution Cedar gate and also found the address change after item change gap ([github.com/ScopeBlind/benchmark-replays](https://github.com/ScopeBlind/benchmark-replays)). Our tier 0 and tier 1 checks, the replay and the address gap reproduce and extend that work.
- Policy to rules compilers already exist: NOMOS (arXiv 2610.11030), IBM ToolGuard (arXiv 2507.16459) and AWS AgentCore Policy with Cedar.
- PolicyGuard returns fixes to the agent (arXiv 2606.29225). CaMeL does proper taint tracking (arXiv 2503.18813).
- What we add: the intent check (a model only reads the customer's words into quotes, code drops any quote not in the chat, code decides), the measurement on real failures, two further tool gaps (ownership not checked, identity exchanges accepted; we did not find these reported), and an open TypeScript implementation with an API and SDK.

## Clean tasks and fixed false-flag rate

`npm run eval:clean` writes `backend/data/results/real-failures-clean.json`, shown on [Benchmarks](/benchmarks). It makes no model calls.

- **Clean tasks.** Amazon's tau2-bench-verified lists 28 corrected retail tasks, but the FIXES.md numbers differ from ours, so it is not used by number. Instead we diffed our retail `tasks.json` against Amazon's by task id: 28 tasks differ in scenario text and 8 in expected actions, the same counts as FIXES.md. We did not read each change. Flagged share of wrong-write runs: 24.8% (13 to 40) on the 79 tasks left after dropping every changed task plus 105 and 64 (issue 321), 34.4% (23 to 47) without the 8 changed-action tasks, and 33.2% (22 to 45) on all 114 tasks. Passing runs flagged: 15.2% on those 79 and 16.9% on all tasks. On cleaner tasks the catch rate is lower than on all tasks, though the intervals overlap.
- **Recall at a fixed false-flag rate.** Each write gets a score: the noisy-or of the train precision of every rule that fires, shrunk toward the train base rate. A run's score is its highest write score. The threshold is the (1 - rate) quantile of passing-run scores, redrawn in every bootstrap resample of tasks. On all tasks, 20.2% (0 to 30) of the 307 wrong-write runs are caught at 5% false flags and 23.5% (13 to 34) at 10%. On the 40 test tasks it is 6.9% (0 to 33) and 16.8% (1 to 37). The score is coarse, with many ties, so the intervals are wide.
- **Rules versus intent.** Of the 307 wrong-write runs, rules alone flag 7 and the intent check adds 95.

## Fixes tried on real failures

Every fix was measured on the 74 train tasks only, then the rules were frozen and the 40 test tasks were run once. Recall is the share of wrong-write runs flagged. Flag rate is the share of passing runs with at least one ASK or BLOCK. All numbers use the word-matching reader.

| Step (train only) | Recall | Passing runs flagged |
| --- | --- | --- |
| Before | 25.7% | 20.2% |
| Option checks against the catalog (named options, synonyms) | 30.1% | 20.0% |
| Cheapest and most expensive fix (skip total budgets, per product, in-stock siblings) | 30.1% | 19.3% |
| Cancel checks and typed order check | 37.4% | 19.5% |
| Rules with precision below 0.2 on train set to WARN | 35.0% | 14.3% |

| Split | Recall before | Recall after | Flag rate before | Flag rate after |
| --- | --- | --- | --- | --- |
| Train (74 tasks) | 25.7% (13 to 39) | 35.0% (20 to 50) | 20.2% (13 to 28) | 14.3% (9 to 21) |
| Test (40 tasks) | 29.7% (14 to 50) | 29.7% (15 to 50) | 27.8% (17 to 40) | 21.3% (11 to 32) |
| All | 27.0% (17 to 38) | 33.2% (22 to 45) | 23.0% (17 to 29) | 16.9% (12 to 22) |

Dropped because they did not help on train: an item count check (precision 0.10 against a 0.15 base rate), a check that the order holds a product the user named (0 of 10 fires on wrong writes), and a card brand check (it only fired on runs already flagged). Demoting the noisy rules costs recall on the synthetic same user swap mutation, from 75.5% to 66.6%. On test, recall did not move; the gain there is fewer false flags. The test intervals are wide and overlap before and after. `scripts/rule-precision.ts` writes `backend/core/rules/tuning.json`.

## Limits

- The evaluation is offline, with simulated customers. It makes no claim about task success.
- "Gold" is the benchmark's expected action. Gold-matching calls include policy violations. Matching the benchmark is not the same as correct.
- The edits are synthetic. They are not model hallucinations and do not reflect real mistakes.
- The checks do not catch everything. About 75% of real wrong-write runs are missed on the clean tasks (about 67% on all tasks), and they ask on 15% to 17% of passing runs.
- Retail is the only shipped domain. Rules are typed TypeScript per domain.
- The API reads records you send. A server-side adapter is an extension point, not shipped.
- The language-model reader runs through Groq with a disk cache. It is not a local model. It is used only in the sampled evaluation, not at check time.

## Reproduce

```bash
npm run preprocess
npm run eval
```

The run takes about 10 seconds. It rewrites `backend/data/results/results.json`, which the site reads.
