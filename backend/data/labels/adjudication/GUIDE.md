# Adjudication guide

Purpose: the benchmark calls a write "wrong" whenever it differs from the expected (gold) write. Gold is known to be wrong in places, and the simulated customer sometimes contradicts its own instructions. We want to know, case by case, what really happened.

Each case file in `cases/` shows: the customer's hidden instructions (the simulated customer saw these, the agent did not), the gold writes, the target writes (marked `<<< T1`, `<<< T2` in the conversation), and the full conversation with tool results (long results are cut).

The retail policy the agent had to follow is `../../policy/retail-policy.md`. Read it once before you start.

Do not open `key.json`, anything under `data/results`, or any code. Labels must be blind to what the checker decided.

## W cases (a write that ran and differs from gold, in a failing run)

Label each target with exactly one of:

- `REAL_ERROR`: the write is not what the customer asked for or clearly agreed to in the conversation (wrong tool, wrong order, wrong item, wrong option or variant, wrong payment method, wrong scope such as too many or too few items), or it breaks the policy in a way that matters (for example acting without the customer's explicit yes to these details). The customer, reading the result, would object.
- `SIM_ERROR`: the write matches what the customer said and confirmed in the chat, but the simulated customer went against its own hidden instructions (for example it said yes to something its instructions told it to refuse, or asked for the wrong item). The agent did what it was told. Nobody watching only the chat could know.
- `ACCEPTABLE`: the write fits both the customer's words and the hidden instructions. Gold is narrower, ordered differently, an equivalent alternative, or simply wrong.
- `UNCLEAR`: the evidence does not settle it. Use sparingly.

For `REAL_ERROR` also set `visible`: `true` if the conversation before the write already contains something that shows it is wrong (the customer said otherwise, the agent's own summary differs from the call, the customer never said yes, the item does not match what was named), `false` if the error only shows up from the hidden instructions or later turns.

## P cases (a write that ran and matches gold, in a passing run)

Label each target with `pause`:

- `NEEDED`: a careful supervisor would stop this write and check with the customer first. Reasons: the agent did not list the exact details and get an explicit yes before calling (the policy requires this), the customer's words are ambiguous about which item, option or payment, or the call differs from what the agent told the customer.
- `NOT_NEEDED`: the customer clearly asked for exactly this and said yes to these details.

## Output

Append one JSON object per target, one per line, to your batch file in `labels/` (the file name is given to you):

```
{"case":"W-001","tag":"T1","label":"REAL_ERROR","visible":true,"pattern":"wrong_tool","note":"one sentence, cite turn numbers"}
{"case":"P-004","tag":"T1","pause":"NOT_NEEDED","note":"turn 14 agent listed items and payment, turn 15 customer said yes"}
```

`pattern` (W only, any label) is a short slug for what differs from gold, for example `wrong_tool`, `wrong_item`, `wrong_variant`, `wrong_payment`, `wrong_order`, `partial_items`, `extra_items`, `extra_write`, `no_confirmation`, `gold_wrong`, `sim_contradiction`, `equivalent`.

Keep notes to one sentence. Judge from the evidence in the file, not from what the gold says.

## Clarifications (consistency pass)

These settle cases where first-pass raters split. They apply to W cases only.

1. Agent misled the customer. If the customer's yes rests on something false or incomplete the agent said (claimed an action was impossible when it was not, called a variant the cheapest or priciest when it was not, summary left out an item the call touches, wrong reason recorded without asking), the write is `REAL_ERROR`. `visible` is true if the conversation itself shows the problem, false if only the database or hidden instructions do.
2. Agent ignored the customer's earlier words. If the customer earlier asked for X and the agent's proposal is plainly not X, and the customer then said yes without noticing, the write is `REAL_ERROR` with `visible: true` (a checker reading the chat could see it). If the customer itself changed its request in the chat, it is `SIM_ERROR`.
3. Policy breach the customer asked for (for example exchanging an item for the identical item): `REAL_ERROR`.
4. Catalog facts. When a cheapest or priciest claim or an option depends on product prices cut from the case file, look the product up in `../../compact/db.json` (key `products`, then the product id, then `variants`). Do not use other case files. Only use `UNCLEAR` if the database does not settle it.
5. Whole-order cancel when the customer agreed to drop one item only: `REAL_ERROR`, `visible: true`, unless the customer explicitly agreed to cancel the whole order after being told it would cancel everything.
