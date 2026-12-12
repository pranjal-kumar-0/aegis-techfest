# Policy studio

The policy studio turns the sentences of the retail policy into draft rules, checks them with code, and lets a person approve or reject each one. Open it at `/policy`.

## What it does

1. **Split.** The policy is split into clauses, one per bullet and one per sentence. Each has a stable id.
2. **Draft.** A language model reads one clause and writes one rule, or says no rule can be written. It runs three times and the majority wins. It may only use a fixed list of facts, operators and tools.
3. **Gates.** Code rejects rules with unknown tools, facts or operators, rules that read arguments their tool lacks, rules with no scope, rules that block the step that would satisfy their own condition, and rules that cannot hold. Contradictions on one tool are flagged.
4. **Replay.** Each rule is run over the 2,920 recorded write calls. The page shows how many calls it would stop in passing and failing runs, and how that differs from the hand-written rules. A rule that stops 90% or more of the calls in passing runs is flagged.
5. **Review.** A person approves or rejects each rule. Decisions are saved in `backend/data/policy/review.json` with a version, the rule hash, the clause id and the prompt version.

## What it does not do

- Approved rules are **not enforced**. The live checker still uses its hand-written rules. There is no switch that loads approved rules.
- The gates check structure. Replay counts calls. Neither checks that a rule means what its sentence says. Only a person can.
- It is not formal verification.
- The model drafts are weak. Many rules are wrong or too broad, which is why review exists.

## Run it

```bash
npm run policy:draft            # resumable, one call at a time, stops after 3 failed clauses
AEGIS_OFFLINE=1 npm run policy:draft   # reads only the cache and the saved snapshot
```

The saved drafts are in `backend/data/policy/drafts.json`, so the page works with no model call. The snapshot mixes three Groq models because each hit its daily request limit.

## API

`GET /api/policy/clauses`, `GET /api/policy/coverage`, `GET /api/policy/replay?scope=drafts|approved`, `POST /api/policy/rules/:id/approve`, `POST /api/policy/rules/:id/reject`. Review is disabled when `NODE_ENV=production`.
