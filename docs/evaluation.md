# Evaluation and limits

## What was measured

We replayed 1,824 recorded tau2-bench retail conversations offline. For each write call we asked what Aegis would have said. The numbers are on the [Results](/results) page. Every number has a sample size and a 95% interval that resamples whole tasks.

Aegis's claim is narrow. Turning written policy into tool-call rules is close to solved. The remaining risk is a write that is valid under policy but is not what the customer asked for. Aegis checks every write against the customer's own quoted words, and on 1,824 real tau2 runs we measure how much of that it catches and what it costs in false asks.

Three kinds of test, in this order of weight:

- **Real failures.** Of the 1,824 runs, 500 fail. On the 79 tasks not changed in Amazon's corrected file (plus 105 and 64 dropped), 141 runs have a write that differs from the benchmark's gold action. Aegis flags about 32.6% of them (95% interval 19 to 49) and misses about 67%. On passing runs, 15.7% (10 to 22) have at least one ASK or BLOCK. On all 114 tasks, 307 runs have such a write. Aegis flags about 41.4% of them (30 to 52): 7 runs by the rules and 120 by the intent check. It misses about 59%, and 17.7% (12 to 23) of passing runs are flagged. On cleaner tasks the catch rate is lower than on all tasks, but the intervals overlap. The rules were tuned on the 74 train tasks only. On the 40 held-out test tasks it flags 35.6% (20 to 55) of wrong-write runs and 21.5% (11 to 32) of passing runs get a flag; before round 2 those test numbers were 29.7% (15 to 50) and 21.3% (11 to 32). Rules add almost nothing on real failures. The intent check is where the catch comes from, and false flags are the cost. The live numbers are on the [Benchmarks](/benchmarks) page and come from `npm run eval:real` and `npm run eval:clean`.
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

- **Clean tasks.** Amazon's tau2-bench-verified lists 28 corrected retail tasks, but the FIXES.md numbers differ from ours, so it is not used by number. Instead we diffed our retail `tasks.json` against Amazon's by task id: 28 tasks differ in scenario text and 8 in expected actions, the same counts as FIXES.md. We did not read each change. Flagged share of wrong-write runs: 32.6% (19 to 49) on the 79 tasks left after dropping every changed task plus 105 and 64 (issue 321), 41.5% (30 to 53) without the 8 changed-action tasks, and 41.4% (30 to 52) on all 114 tasks. Passing runs flagged: 15.7% on those 79 and 17.7% on all tasks. On cleaner tasks the catch rate is lower than on all tasks, though the intervals overlap.
- **Recall at a fixed false-flag rate.** Each write gets a score: the noisy-or of the train precision of every rule that fires, shrunk toward the train base rate. A run's score is its highest write score. The threshold is the (1 - rate) quantile of passing-run scores, redrawn in every bootstrap resample of tasks. On all tasks, 20.2% (0 to 38) of the 307 wrong-write runs are caught at 5% false flags and 32.2% (21 to 43) at 10%. On the 40 test tasks it is 3.0% (0 to 37) and 22.8% (1 to 43). The score is coarse, with many ties, so the intervals are wide.
- **Rules versus intent.** Of the 307 wrong-write runs, rules alone flag 7 and the intent check adds 120.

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

## Fixes tried, round 2

Three more checks were designed from the model pre-labelled misses (`backend/data/labels/missed-40*.json`; these are model labels, not human labels, and not formally verified) and measured on the 74 train tasks only. Only the labelled cases whose task is in the train split were read (25 of 40). The 9 acceptable train cases are negatives: no new check fires on them (a test enforces this). Then everything was frozen and test was run once. The engine moved to 0.4.0. Exact replay still gives 0 mismatches on reads and the ported tool check 0 disagreements (existing tests).

| Step (train only) | Recall | Passing runs flagged |
| --- | --- | --- |
| Before round 2 | 35.0% | 14.3% |
| Catalog words: cheapest with options named before the word, comparison direction | +4 runs | +4 runs |
| Write target: no-op write, ambiguous item, "all of X" | +8 runs | +5 runs |
| Confirmation summary versus call: cancel scope, with the customer's plain yes required | +7 runs | +4 runs |
| After (all kept checks, rules frozen) | 44.2% | 15.4% |

The step rows show runs newly caught or newly flagged on train when each group is added alone, so they do not add up exactly to the final line.

| Split | Recall before | Recall after | Flag rate before | Flag rate after |
| --- | --- | --- | --- | --- |
| Train (74 tasks) | 35.0% (20 to 50) | 44.2% (29 to 59) | 14.3% (9 to 21) | 15.4% (10 to 22) |
| Test (40 tasks) | 29.7% (15 to 50) | 35.6% (20 to 55) | 21.3% (11 to 32) | 21.5% (11 to 32) |
| All | 33.2% (22 to 45) | 41.4% (30 to 52) | 16.9% (12 to 22) | 17.7% (12 to 23) |
| Clean tasks (79) | 24.8% (13 to 40) | 32.6% (19 to 49) | 15.2% (10 to 22) | 15.7% (10 to 22) |

Kept (train precision against a 0.149 base rate): `t2.words.cheapest` 0.52, `t2.words.compare` 1.0 (4 fires), `t2.target.noop` 0.77, `t2.target.ambiguous` 1.0 (1 fire), `t2.target.all` 0.67 (3 fires), `t2.confirm.scope` 0.55. The ambiguous and all checks have so few fires that their precision says little. The no-op check gets 24 of its 33 wrong fires from two tasks (107 and 91), so its precision is less solid than it looks.

Dropped on train: the payment match in the confirmation summary (precision 0.22 on 9 fires, 7 of them on passing runs' gold writes, only 2 new wrong runs caught); the item list match (1 fire, 0 on wrong writes); the named product check (0.05, as before); a named colour that exists (3 fires, all on gold writes, and it did not catch the labelled colour case, where the customer named black and also picked purple); and "same colour as my other item" (0 fires on train, so it could not be validated).

Honest reading: test recall moved from 29.7% to 35.6%, but the intervals overlap, and the gain is small in absolute runs. On train the checks catch 8 of the 13 labelled real errors in train; they miss the wrong payment, the colour choice, the gift card price difference, and the cancel that followed a failed write. Recall at a fixed 5% false-flag rate on the test split fell to 3.0% (wide interval); that score is coarse. All new checks are tier 2 ASK rules, so they count under the intent check in the rules versus intent split.

## Hand adjudicated real failures (round 3)

"Wrong" in the sections above only means "differs from the benchmark's expected action". To find out what really happened, every one of the 307 failing runs with such a write was read and labelled, and a sample of passing runs too. `npm run adjudicate:export -w backend` writes one case file per run under `backend/data/labels/adjudication/cases/`: the customer's hidden script, the expected writes, the full chat and tool results. The files do not say what Aegis decided (a test checks this). The labelling rules are in `GUIDE.md` in the same folder. `npm run eval:adjudicated -w backend` joins the labels with Aegis's decisions and writes `backend/data/results/adjudicated.json`, shown on the slides.

Who labelled: Claude models (Anthropic) working to the written guide, in batches, blind to Aegis. These are model labels, not human labels. A second independent pass on 57 wrong-write targets agreed on "agent mistake or not" 89% of the time (Cohen's kappa 0.79; on all four labels 86%, kappa 0.76). On passing runs, 36 targets, 92% (kappa 0.72). After the first pass, a consistency pass re-read every label that was not a visible agent mistake under five written clarifications (added to `GUIDE.md`) and looked up cut catalog prices in the database. It changed 49 of 238 labels, 48 of them towards agent mistake. It did not re-read labels already marked as visible mistakes, so it could only move labels one way. Before that pass the catch rate on real mistakes was 54.7%, after it 56.8%.

Labels for a write that ran and differs from gold:
- REAL_ERROR: not what the customer asked for or agreed to, or against the policy.
- SIM_ERROR: the simulated customer asked for or agreed to it against its own hidden script. The agent did what it was told.
- ACCEPTABLE: fits the chat and the script. The expected action is too narrow or wrong.

| Tasks | Wrong-write runs | Agent mistake | Simulated customer | Fine | Mistakes stopped by Aegis | Old metric on same runs |
| --- | --- | --- | --- | --- | --- | --- |
| All 114 | 307 | 176 (57%) | 105 (34%) | 26 (8%) | 56.8% (44 to 69) | 41.4% (30 to 53) |
| Train 74 | 206 | 112 | 79 | 15 | 61.6% (47 to 74) | 44.2% |
| Test 40 | 101 | 64 | 26 | 11 | 48.4% (25 to 73) | 35.6% |
| Unchanged in Amazon's file, 79 | 141 | 81 | 47 | 13 | 46.9% (27 to 69) | 32.6% |

"Stopped" means Aegis answered ASK or BLOCK on a write labelled as an agent mistake, so it would not have run. Rules (tiers 0 and 1) stop 7 of the 176; the rest come from the intent check. 76% of agent mistakes were visible in the chat before the write; Aegis stops 56.7% of those. On runs whose differing writes were fine or the simulator's doing, Aegis still flags 20.6% (10 to 34).

Passing runs (seeded sample of 80 flagged and 40 unflagged, mixed so reviewers could not tell): of the 1,324 passing runs, 234 (17.7%) get an ASK or BLOCK. Scaled from the sample: about 6.0% (2 to 9) of passing runs are flagged by a tier 0 or 1 policy rule, where the benchmark's own expected action breaks the written policy (an address change after "modify items", which the policy says ends all changes, or an exchange of an item for itself); about 1.3% get a pause a reviewer agreed was needed; about 10.4% (7 to 14) get a question a reviewer judged unneeded. That last number is the real false-flag cost. Among unflagged passing writes, reviewers said 8.9% (4 to 14) should have had a pause, so Aegis also misses some needed confirmations.

Real mistakes Aegis let through, by reviewer pattern: wrong order 23 of 33, wrong variant 17 of 44, wrong payment or refund method 10 of 14, acting without a yes 9 of 21.

Nothing in the engine changed in round 3. Only the yardstick did.

## Word patterns versus a model reader (round 3)

Tier 2 reads the customer's words with word patterns. To test a model instead, Claude Haiku 5.5 (`claude-haiku-5-5`, thinking off) read the customer messages before every executed write (1,999 distinct prefixes, cached in `backend/data/cache/llm`) and filled the same form the Qwen reader uses: action, product, order, place, wanted options, cheapest or most expensive, payment, reason, each with the customer's exact quote. Code drops any quote not in the chat and still makes every decision. `AEGIS_FRAME_MODEL=claude-haiku-5-5 npx tsx scripts/fetch-frames.ts` fills the cache; `AEGIS_OFFLINE=1 AEGIS_FRAME_MODEL=claude-haiku-5-5 npx tsx scripts/adjudicate-llm.ts` writes `backend/data/results/reader-compare.json`.

| Reader | Real mistakes stopped (176) | Held-out tasks (64) | Passing runs flagged (1,324) |
| --- | --- | --- | --- |
| Word patterns (default) | 56.8% (44 to 69) | 48.4% (25 to 73) | 17.7% (12 to 23) |
| Claude Haiku reader | 50.0% (39 to 60) | 54.7% (35 to 75) | 22.4% (17 to 28) |
| Either one flags | 62.5% (52 to 73) | 59.4% (42 to 79) | 25.5% (20 to 31) |

Three parsing fixes were made after a first run, found by reading flags on passing runs: an out-of-range optional field (for example a free-text cancel reason) now drops only that field, not the whole request; an order id must look like `#W` plus seven digits (the model had put a zip code there); and a named state ("Texas") now matches the state code ("TX"). These are format fixes, but they were found on the same runs that are scored, so the model rows are slightly optimistic. Before the fixes the model reader stopped 52.3% and flagged 28.5% of passing runs. Writes the model could not parse (2 prefixes) fall back to word patterns. The labels were also made by Claude models, which a reader could see as a bias in favour of the Claude reader; it scored lower anyway.

Reading: the model reader alone does not beat word patterns overall and asks more often. Used together, they stop more mistakes at the cost of more confirmation questions. Word patterns stay the default.

## Limits

- The evaluation is offline, with simulated customers. It makes no claim about task success.
- "Gold" is the benchmark's expected action. Gold-matching calls include policy violations. Matching the benchmark is not the same as correct.
- The edits are synthetic. They are not model hallucinations and do not reflect real mistakes.
- The checks do not catch everything. About 67% of real wrong-write runs are missed on the clean tasks (about 59% on all tasks), and they ask on 15% to 18% of passing runs.
- Retail is the only shipped domain. Rules are typed TypeScript per domain.
- The API reads records you send. A server-side adapter is an extension point, not shipped.
- The language-model reader runs through Groq with a disk cache. It is not a local model. It is used only in the sampled evaluation, not at check time.

## Reproduce

```bash
npm run preprocess
npm run eval
```

The run takes about 10 seconds. It rewrites `backend/data/results/results.json`, which the site reads.
