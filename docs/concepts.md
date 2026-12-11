# Concepts

## Decisions

| Decision | Meaning | What the agent does |
|---|---|---|
| ALLOW | Every check passed. | Run the tool. |
| ASK | The call may be right, but it does not match what the user said. | Confirm with the user, then retry. |
| BLOCK | The call is wrong against the database or the policy. | Read the reason, fix the call, retry. |

The `reason` field is plain text for the agent. It is `null` on ALLOW.

## Tiers

Checks run cheapest first. A call stops at the first tier that can decide it.

| Tier | Label | Examples |
|---|---|---|
| 0 | Shape and existence | The order, item and payment ids exist and are well formed. |
| 1 | Policy and ownership | The order belongs to this customer, the status allows the action, the id came from the user or a tool. |
| 2 | Matches what the user asked | The customer's words agree with the database record. |

A BLOCK at tier 0 or 1 means the call is wrong. An ASK at tier 2 means it may be fine but needs confirmation.

## What is checked

Only write calls are checked. In the retail domain these are `cancel_pending_order`, `exchange_delivered_order_items`, `modify_pending_order_address`, `modify_pending_order_items`, `modify_pending_order_payment`, `modify_user_address` and `return_delivered_order_items`.

Read tools return ALLOW with `decidedAt: null`. Unknown tools do the same, with `call.kind` set to `unknown`.

## Profiles

- `strict` is the default. It asks whenever the call and the customer's words disagree.
- `benchmark` records policy-order rules as warnings instead of blocking. It is used to compare with the tau2-bench answers.

## Where records come from

The checker needs the current database rows for every id in the call. See [records semantics](./api.md#records).

## How the demo decides

Each demo case replays a recorded conversation. The recorded call is checked with the strict profile. Break it edits the call and sends it for a new check. The verdict on screen is what the API returned. The page stores none.

The customer's words are read with a fixed vocabulary in code. A variant where a language model fills the slots, quoting only the customer's words, is measured on the [Results](/results) page.

## The pre-trade analogy

A trading desk checks an order before it reaches the market. Aegis does the same for agent actions.

| Pre-trade check | Aegis |
|---|---|
| Price band and fat finger checks | Tiers 0 and 1 |
| Account and position limits | Ownership and gift card balance |
| Order to intent match | Tier 2 |
