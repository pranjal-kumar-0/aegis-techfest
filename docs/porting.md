# Porting to a new domain

Retail is the only domain that ships. Rules are typed TypeScript per domain. There is no rule language and no config file.

## What a domain needs

1. **Argument schemas.** One zod schema per write tool, as in `backend/core/schema.ts`. They give tier 0 its shape checks.
2. **Rules.** `Rule` objects, as in `backend/core/rules/types.ts`. Each has an id, a tier, the tools it applies to, a label and a severity.
3. **Records.** The checker needs the rows that the call refers to.

## Writing a rule

A rule has this shape:

- `id`: a stable name such as `t1.owner`.
- `tier`: 0, 1 or 2.
- `tools`: the write tools it runs on.
- `severity`: `BLOCK`, `ASK` or `WARN`.
- `run(ctx)`: returns pass, fail or `null` when the rule does not apply.

Keep tier 0 for existence and shape, tier 1 for policy and ownership, and tier 2 for agreement with the user's words.

## Supplying records

Two options:

- Send `records` with each request. This works today and needs no server change.
- Implement `RecordAdapter` on the server. It loads the rows for a set of ids at check time. The interface exists in `backend/core/check.ts`. No implementation ships.

## What is not generic yet

- The `domain` field accepts only `retail`.
- The tier 2 reader is built for retail intents.
- Record types `User`, `Order` and `Product` are the retail shapes.

Expect to write the rules and the intent reader for a new domain.
