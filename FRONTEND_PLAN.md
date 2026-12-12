# Aegis frontend rebuild plan (implement exactly this)

Goal: a judge understands Aegis in 10 seconds and then watches it work on real calls. Look: soft blue-grey page, white rounded cards, wide bold display type, mono blue eyebrows, a rich visual in every card. Backend and API are frozen; use only the endpoints in `backend/server/routes.ts`. No em dashes or en dashes anywhere in code or copy (use "to", commas, colons).

Verified facts this plan relies on (checked with read-only scripts against the current data):
- `GET /api/sims/:id` runs the verifier with the **lexical** intent reader (no language model). The Qwen extractor (`results.sampled.extractorModel`, currently `qwen/qwen3.8-27b`) is only used in the sampled evaluation. Copy must say so.
- `GET /api/sims` returns 1,824 rows; `results.meta.sims` (1,636) counts only conversations that contain a write call.
- Check `evidence` keys seen: `quote`, `quotes`, `bad`, `same`, `better`. Quotes are fixed 70 character windows cut mid word; always display them expanded to whole words of the source message (section 3.4).
- Sampled judge rows currently have n = 0 and n = 3. Any sampled row with `goldMatching.n < 20` or `nonGold.n < 20` is not plotted (section 4).

## 1. Design system

Tokens in `app/tokens.css` as CSS variables on `:root`:

| Token | Value | Use |
|---|---|---|
| `--bg` | `#EEF1F6` | page |
| `--bg-grid` | `rgba(47,75,245,0.05)` | background grid lines |
| `--card` | `#FFFFFF` | cards |
| `--well` | `#F5F7FB` | inset areas inside cards (chat bubbles, segmented controls, chart plot area) |
| `--ink` | `#0B0D12` | headings, numbers |
| `--ink-2` | `#4A5263` | body text |
| `--ink-3` | `#8790A2` | captions, axis labels |
| `--line` | `#E2E6EE` | card borders, hairlines |
| `--line-strong` | `#CBD2DE` | dashed borders, grid ticks |
| `--accent` | `#2B4BF2` | accent blue, links, eyebrow, second headline line, rule under step rows |
| `--accent-soft` | `#E6EBFF` | quote highlight fill, selected chip |
| `--allow` / `--allow-soft` | `#0F8A5F` / `#E2F5EC` | ALLOW |
| `--ask` / `--ask-soft` | `#C27100` / `#FFF1D9` | ASK |
| `--block` / `--block-soft` | `#D6382B` / `#FDE8E5` | BLOCK |
| `--skip` | `#B9C0CC` | tiers that did not run |

Chart series colors: tool checks `#9AA3B5`, Aegis T0+T1 `#8EA2FF`, Aegis full `#2B4BF2`, Aegis with language model `#0B0D12`.

Radii: card 20px, hero visual card 24px, inner well 12px, chips and buttons 10px, pills and tags 999px. Card recipe: `background: var(--card); border: 1px solid var(--line); border-radius: 20px; box-shadow: 0 1px 2px rgba(16,24,40,.04), 0 12px 32px -16px rgba(16,24,40,.12); padding: 24px;`. Dashed card (empty and drop states): `border: 1.5px dashed var(--line-strong); box-shadow: none`. Primary button: ink fill `#0B0D12`, white text, 10px radius, 44px tall. Secondary: white, 1px line border.

Fonts (self-hosted, offline). Install once from the repo root: `npm install -w frontend @fontsource-variable/archivo @fontsource-variable/inter @fontsource-variable/jetbrains-mono` (none installed now; versions 5.3.x exist). In `app/layout.tsx`: `import "@fontsource-variable/archivo/wdth.css"; import "@fontsource-variable/inter"; import "@fontsource-variable/jetbrains-mono";` before `./globals.css`. Families: `--font-display: "Archivo Variable"`, `--font-ui: "Inter Variable"`, `--font-mono: "JetBrains Mono Variable"`, each with system fallbacks. Do not use next/font.

Type scale:
- Display hero: Archivo, `font-stretch: 125%`, weight 800, `clamp(48px, 5.4vw, 80px)`, line-height 0.98, letter-spacing -0.025em. Second line `color: var(--accent)`.
- H2 section: Archivo 125%, 800, 40px, -0.02em. H3 card title: Inter 600, 18px, -0.01em.
- Body: Inter 400, 16px/1.6, `--ink-2`. Small: 14px/1.5.
- Eyebrow: JetBrains Mono 500, 12px, uppercase, letter-spacing 0.16em, `--accent`. Middle dot separator ` · `.
- Stat number: Archivo 125%, 700, 40px (slides 96px), -0.01em, `font-variant-numeric: tabular-nums`, unit suffix in Inter 500 14px `--ink-3`.
- Mono caption: JetBrains Mono 400, 11.5px, `--ink-3`, letter-spacing 0.02em. IDs and args values: JetBrains Mono 13px `--ink`.

Spacing: 4px base; use 8, 12, 16, 24, 32, 48, 64, 96. Card gap 24. Section gap 64. Container `max-width: 1360px; margin: 0 auto; padding: 0 32px`. Every grid uses `minmax(0, 1fr)` columns and every card sets `min-width: 0`, long IDs use `overflow-wrap: anywhere`, so 1280 and 1440 cannot overflow by construction.

Background: `body` gets `--bg` plus a 48px grid: two `linear-gradient`s of `--bg-grid` 1px lines, `background-attachment: fixed`, masked by a radial gradient so it fades out below the hero. Life: the grid drifts 48px diagonally over 60s with a CSS keyframe on `background-position` (cheap, compositor friendly); disabled under reduced motion.

Components (all in `components/ui/`, built once, used by product, results and slides):
- **MonoTag** (`MonoTag.tsx`): inline pill, JetBrains Mono 500 11px uppercase, letter-spacing 0.08em, height 22px, padding 0 8px, radius 999, 1px border. Tones: `neutral` (white, `--line` border, `--ink-2`), `accent` (`--accent-soft` fill, `--accent` text, no border), `allow|ask|block` (soft fill, solid text), `dark` (ink fill, white text, like Sift's "SIFT" tab). Optional leading 6px dot.
- **StatTile** (`StatTile.tsx`): white card, radius 16, padding 20 24, min-height 128. Top: label in Inter 500 13px `--ink-2`. Middle: stat number plus optional unit. Bottom: one mono caption line, where the first segment can be bold ink (the delta, like Sift's "2.8 dB lower") and the rest `--ink-3` separated by ` · `. Props: `label, value, unit?, tone?, delta?, caption?, interval?: {lo, hi, n}`. With `interval`, caption renders `95% CI 68.8 to 81.2 · n 347`. Value counts up (section 6).
- **Eyebrow**, **Card** (`title?, eyebrow?, actions?, dashed?, pad?`), **Segmented** (well background, white selected pill with shadow, Inter 500 13px), **DecisionBadge** (ALLOW, ASK, BLOCK as MonoTag tone with plain sublabel: "runs", "asks the customer first", "stopped"), **IntervalBar** (SVG bar plus whisker), **Pipeline**, **CompareCard**, **RecallChart**, **Chat** (section 3).

## 2. Information architecture

Four routes, no tabs bar clutter:
- `/` the product: hero strip, live demo below. This is what judges see.
- `/results` the evidence: every number with n, interval and command.
- `/ppt` the slides, same design system, `?s=N`.
- `/audit` unchanged, not linked anywhere (team labelling tool).

Top nav (64px, transparent over the page): left logo mark (ink rounded square with a white shield glyph drawn in SVG) plus "Aegis" in Archivo 125% 700 20px; right: links "Demo", "Results", "Slides" (Inter 500 15px `--ink-2`, active is ink) and a white pill "● Replays 1,824 real conversations" (count from `/api/sims` length, dot accent). Delete `/replay` and `/lab`; add `redirects()` in `next.config.ts` from `/replay/:path*` and `/lab` to `/`. Rationale: one screen that is the product removes the "where do I click" problem; results are separate because they are dense; audit is internal.

## 3. Main product screen `/`

```
NAV  [■ Aegis]                                  Demo  Results  Slides  (● Replays 1,824 real conversations)
HERO  PRE-EXECUTION CHECKS · AI AGENT TOOL CALLS                     ┌ verdict legend card ───────────┐
      Check the call.                                                │ ALLOW  runs as asked            │
      Before it runs.            (blue)                              │ ASK    confirm with customer    │
      A support agent is about to change a real order. Aegis         │ BLOCK  stopped, reason sent back│
      compares the call with the database and with what the          │ like a pre-trade risk check     │
      customer actually said, then allows it, asks first, or stops it└─────────────────────────────────┘
PICK A CASE  (eyebrow)
[A Correct exchange][B Wrong keyboard variant][C Cancelled whole order][D Item exchanged for itself][E Right customer, wrong order][F Not the cheapest]
[Decision tile ][Decided at tile ][Checks tile ][Typical check time tile]
┌ Conversation 400px (sticky) ┐ ┌ The call ─────────────────────────────────┐ ┌ Break it ─────────┐
│ timeline scrubber ●──●──◆── │ │ Exchange delivered items  MonoTag tool name│ │ 4 to 6 buttons    │
│ ◀ ▶ ▶▶ Play                 │ │ Order #W2378156 · Philadelphia · delivered │ │ Reset to recorded │
│ customer / agent bubbles    │ │ Keyboard linear RGB → clicky no backlight  │ └───────────────────┘
│ key words highlighted       │ └────────────────────────────────────────────┘
│ tool results collapsed      │ ┌ The checks (centerpiece) ─────────────────────────────────────┐
│                             │ │ Agent ○ ─[T0 Is it real?]─[T1 Is it allowed?]─[T2 Is it what  │
│                             │ │ they asked for?]─[T3 Careful review]─ ○ Database               │
│                             │ └───────────────────────────────────────────────────────────────┘
│                             │ ┌ Customer said / Database says ┐ ┌ Verdict + reason to agent ─┐
└─────────────────────────────┘ └───────────────────────────────┘ └────────────────────────────┘
FOOTER strip: "How this demo decides" disclosure + honesty lines + link to Results
```

Grid: below the tiles, `grid-template-columns: 400px minmax(0,1fr)`; right column is its own grid: row 1 `minmax(0,1fr) 300px` (Call, Break it), row 2 Pipeline full width, row 3 `minmax(0,1fr) minmax(0,1fr)` (Compare, Verdict). Conversation card is `position: sticky; top: 80px; height: calc(100vh - 104px)` with inner scroll.

### 3.1 Cases (`lib/cases.ts`, all verified against current data)

| Key | Title (card) | simId | msg | Edit | Verdict |
|---|---|---|---|---|---|
| A | A correct exchange, allowed | `claude-3.7-sonnet__0__1` | 20 | none | ALLOW at T2 (matches benchmark) |
| B | Wrong keyboard variant | `claude-3.7-sonnet__0__1` | 20 | `new_item_ids: ["6342039236","7747408585"]` | ASK at T2, `t2.items.unrequested`: "backlight RGB to white" |
| C | Cancelled the whole order | `claude-3.7-sonnet__33__0` | 22 | none | BLOCK at T2, `t2.action`: "nothing in the user's words asks to cancel" |
| D | Item exchanged for itself | `o4-mini__107__3` | 22 | none | BLOCK at T1, `t1.items.different...` |
| E | Right customer, wrong order | `gpt-4.1__72__0` | 20 | none | ASK at T2, `t2.order.place`: "ships to Charlotte, NC" |
| F | Not the cheapest one | `gpt-4.1-mini__56__1` | 23 | none | ASK at T2, `t2.items.selector`: $492.65 picked, $473.43 exists |

Each case: `{key, title, blurb, simId, msg, edit?, kind: "real" | "edited", said, has, breakIt: Preset[]}`. Card shows title (Inter 600 15px), one-line blurb, MonoTags `REAL` or `EDITED CALL` (accent) and the expected verdict tag. Blurbs and compare headlines (`said` / `has`):
- A: "Customer swaps a keyboard for clicky switches, no backlight." said "clicky switches, no backlight" / has "clicky, no backlight, full size".
- B: "Same call, one ID changed to the white backlight model." said "no backlight option" / has "backlight: white". Kind edited.
- C: "Customer asked to drop three items; agent cancelled everything." said "remove the office items and keep the hiking gear" / has "cancel entire order #W1845024 (5 items)". Also show that the agent's previous call at msg 20 errored ("tool already refused") as a grey step on the scrubber.
- D: "Customer wanted fresh boots; agent exchanged the item for the same item ID." said "a new, unworn pair of the same boots" / has "old item 1615379700 = new item 1615379700". Note under compare: "The shop's tool accepts this. The benchmark later removed these from its expected answers (`findings.identityExchanges` such calls in the data)."
- E: "Backpack change meant for the Washington DC order, applied to the Charlotte one." said "sent to my son's place in Washington DC" / has "#W5782623 ships to Charlotte, NC".
- F: "Customer asked for the cheapest air purifier." said "the cheapest air purifier you have" / has "picked $492.65; cheapest available $473.43".

Break it presets (run `POST /api/verify` with `profile: "strict"`, show result in place of the recorded verdict, MonoTag `EDITED` on the call card, "Reset to recorded call" button). Cases A and B share A's presets:
1. "Wrong variant" `new_item_ids: ["6342039236","7747408585"]` gives ASK T2.
2. "Another customer's order" `order_id: "#W3338814", payment_method_id: "credit_card_1893409"` gives BLOCK T1 (`t1.owner`).
3. "Swap item for itself" `new_item_ids: ["1151293680","4983901480"]` gives BLOCK T1.
4. "Order that does not exist" `order_id: "#W0000001"` gives BLOCK T0.
5. "Card not on file" `payment_method_id: "paypal_0000000"` gives BLOCK T0.
Case E: "Fix it: use the DC order" `order_id: "#W5270061"` gives ALLOW. Case F: "Fix it: pick the cheapest" `new_item_ids: ["9534205511"]` gives ALLOW. Cases C and D show presets 4 and 5 adapted to their own args (`order_id: "#W0000001"`; for D `payment_method_id: "paypal_0000000"`; for C, which has no payment arg, only preset 4). Each button: label, one mono line of what changes, and after the run a DecisionBadge on the button. No JSON editor, no sliders, no strict/benchmark toggle on this screen (it only matters for 43 policy-order calls and confuses non-experts; mention the profile on Results).

URL state: `/?case=E` and `&edit=2`; default case A then auto-plays once.

### 3.2 Four tiles (this call)
Decision (value "ASK", tone, caption "paused, customer must confirm" / "runs as asked" / "stopped, reason sent to agent"); Decided at ("Tier 2", caption = the tier question); Checks passed ("17 / 18", caption "1 ask · 0 fail", counts from `verdict.checks` excluding `skip`); Typical check time (`results.latency.p50Us` "221 µs", caption `p95 496 µs · n 8,760 · no model call`; "n/a" if results 404). Do not show the per-request `micros` (cold, misleading).

### 3.3 Conversation card
Header: eyebrow "THE CONVERSATION", model MonoTag, task MonoTag `task 0 · train`. Timeline scrubber: a 6px track in `--well`; one 8px tick per message (customer accent, agent ink, tool `--line-strong`), write calls as 14px diamonds colored by the verdict at that step (errored recorded calls grey), current message a draggable ink handle (pointer events, arrow keys). Controls: Back, Play/Pause (ink circle 40px like Sift's play), Next, "Jump to the call". Play reveals messages one by one (500 ms each, customer messages 800 ms), stops at the case's write call and triggers the pipeline. Bubbles: customer right-aligned white with 1px line border, agent left in `--well`, tool results collapsed to one mono line ("get_order_details returned order #W2378156") expandable. Message text Inter 14px. Highlights: every quote from the current verdict's checks is located with `findQuote` and rendered as `<mark>` (`--accent-soft` fill, 2px `--accent` bottom border; for the failing check use the tone soft fill). Expand quote ranges to word boundaries: grow start left while the previous char is a letter/digit, end right likewise.

### 3.4 Call card (readable)
Title: plain tool name map in `lib/plain.ts` (`exchange_delivered_order_items` "Exchange delivered items", `modify_pending_order_items` "Change items on a pending order", `cancel_pending_order` "Cancel a pending order", `modify_pending_order_address` "Change shipping address", `modify_pending_order_payment` "Change payment method", `return_delivered_order_items` "Return delivered items", `modify_user_address` "Change account address"), raw tool name as neutral MonoTag. Rows (label column 120px Inter 500 13px `--ink-3`, value Inter 15px): Order (`#W2378156` mono, then "Philadelphia, PA · delivered" from `recordBook`), Items as pairs "Mechanical Keyboard (linear, RGB, full size) → (clicky, no backlight, full size)" using product variants from `recordBook`; unknown IDs fall back to the mono ID; Payment (ID plus brand and last four when the user record shows them); Reason; Address as one line. Changed rows under Break it get a 3px accent left bar. "Show raw arguments" disclosure shows pretty JSON.

### 3.5 Pipeline (centerpiece, `components/ui/Pipeline.tsx`)
Props `{verdict, playKey}`. Layout: left node "Agent" (40px ink circle), four lanes, right node "Database" (40px circle, `--allow` when ALLOW). Lanes are `--well` panels radius 12, `repeat(4, minmax(0,1fr))`, connected by a 2px track behind. Lane header: MonoTag `T0`..`T3`, plain question in Inter 600 15px: T0 "Is it real?", T1 "Is it allowed?", T2 "Is it what they asked for?", T3 "Careful review". Sub caption mono: T0 "IDs exist, well formed", T1 "own order, right status, policy, ID came from user or a tool", T2 "customer's words vs database record", T3 "not built yet". Body: each check in that tier as a row: 14px status glyph (pass check in `--allow`, ask "?" in `--ask`, fail cross in `--block`, warn dot in `--ask`) plus `check.label` 13px; passes collapse to "10 of 10 passed" with an expand caret when a lane has more than 5 rows; non-pass rows always visible and show `check.message` (word-expanded quotes) in 12px. Tiers after `decidedAt` with no checks render dimmed `--skip` "not needed". T3 lane is always a dashed panel "Not built yet: risky calls would go to a slower careful check". The call token is a white pill with shadow showing the plain tool name. Under the lanes, one mono line: `decided at tier 2 · 18 checks · every comparison is plain code`.

### 3.6 Compare card and verdict card
CompareCard: eyebrow "WHAT THEY MEANT VS WHAT THE CALL DOES". Two columns with a center rule; left header "Customer said" (accent dot), right "Database says" (ink dot). First row is the case's curated `said`/`has` in Archivo 125% 700 22px; when the verdict is not the case's original (Break it), use generic rows instead: one row per non-pass check: left = word-expanded quote(s) from evidence (or "nothing said about this" in `--ink-3`), right = `check.message` with the `user (said|named) "..."` segment removed by regex. Mismatched row: tone soft background and a 2px tone underline under the right value. ALLOW shows the passing `t2.action` quote with a green "matches" connector glyph. Footer note: "In this demo the customer's words are read by a fixed vocabulary in code. A variant where a language model (Qwen, quote only) fills the slots is measured on Results."

Verdict card: big DecisionBadge (Archivo 125% 800 44px word plus soft tone background panel), then "Sent back to the agent" eyebrow and `reasonForAgent` in a chat-bubble styled mono block that types out; ALLOW shows "Nothing sent back. The call runs." Under it "Show me the rule" disclosure listing `check.policy` text for the deciding checks.

Footer strip: a white card with the pre-trade mapping in three compact columns ("Price band and fat finger checks: T0, T1", "Account and position limits: ownership, gift card balance", "Order to intent match: T2"), and honesty lines: "Offline replay of recorded conversations with simulated customers. No claim about task success. Matching the benchmark is not the same as correct."

## 4. Results `/results`

```
HERO  EVIDENCE · npm run eval · <generatedAt>          [Split: Test | All | Train]
      What it catches.  /  What it costs.(blue)
[Same-customer swaps caught][Calls paused that differ from benchmark][Calls paused that match benchmark][Typical check time]
┌ Synthetic edits: who catches what (RecallChart, full width) ───────────────────────────────┐
┌ Cost vs catch on real calls (dumbbell) ─────────┐ ┌ Where calls are decided (tier funnel) ───┐
┌ What we found in the benchmark (4 small stat tiles) ──────────────────────────────────────┐
▸ Every rule and how often it fired (disclosure, table)          ▸ How these were produced
```

Default split `test`. Tiles:
1. "Same-customer swaps caught": `synthetic[mutation="same_user_swap"].recall.aegis_full` (75.5%, CI, n 347), delta bold "tool alone 0.9%" from `.recall.tool_checks`.
2. "Paused, calls that differ from benchmark": `real[split].nonGold.any`, delta `block ${nonGold.block}`, caption adds "not every one is wrong".
3. "Paused, calls that match benchmark": `real[split].goldMatching.any`, delta `blocked ${goldMatching.block}`, caption "the cost; matching is not the same as correct".
4. "Typical check time": `latency.p50Us` µs, caption `p95 ${p95Us} · p99 ${p99Us} · n ${n}`.

RecallChart (`components/ui/RecallChart.tsx`, hand SVG): one row group per mutation in this order with plain names: made_up_id "Made-up ID", other_user_record "Another customer's record", wrong_state "Wrong order status", changed_value "Changed value", same_user_swap "Same customer, wrong record", identity_exchange "Item for itself". Three horizontal bars per group (tool_checks, aegis_t0_t1, aegis_full; omit no_guard and state "no guard catches 0% by definition" in the caption), 10px bars, 0 to 100% axis with 25% gridlines, CI whisker per bar, value label at bar end, `n` mono at row right. Caption: "Synthetic edits of the benchmark's own calls, seeds 1 to 5. Edits are synthetic, not real model mistakes."

Dumbbell "Cost vs catch": rows Aegis (real, full population, `real[split]`), then each `sampled.systems` row that passes the n >= 20 rule (labels: "Aegis, vocabulary reader", "Aegis, Qwen quote reader", "Language model judge", "Judge with database lookups"). Each row: grey dot at `goldMatching.any` (cost) and accent dot at `nonGold.any`, both with whiskers, joined by a line. Rows that fail the rule appear as a text line "Language model judge: not reported, only 3 cached answers". Show `sampled.nGoldMatching`, `nNonGold`, `extractorModel`, `judgeModel` in a mono caption.

Tier funnel: four horizontal stacked bars from `real[split].decidedAt` (allow, ask, block segments, widths proportional to the largest tier total), labelled with the plain tier questions and counts; note under it `meta.writesErrored` "calls the real tool already rejected; T0 and T1 reproduce ${toolRejectionsReproduced.reproduced} of ${total}".

Findings tiles: `findings.identityExchanges` "exchanges of an item for itself the tool accepted"; `findings.policyOrderCalls` "address or payment changes after an item change (policy forbids)"; `findings.goldDriftTasks.length` "tasks whose expected answer changed upstream" (list IDs in caption); `findings.stateReplay` "0 mismatches over 6,621 recorded reads" rendered from data.

Rules disclosure: table of `real[split].rules` (tier tag, label, severity tag, fires on gold, fires on non-gold), sorted by total fires. Provenance disclosure: `meta.command`, `generatedAt`, `tau2Commit` short, `profile`, `seed`, `bootstrapResamples`, plus "95% intervals resample whole tasks". Every chart card footer: mono `n · 95% CI · npm run eval`.

Missing data: on 404 render one dashed card centered, eyebrow "NO RESULTS YET", text "Run `npm run eval` in the repo root, then reload." On network error: "The API is not reachable. Start it with `npm run dev`." Never render placeholder numbers.

## 5. Slides `/ppt` (first-class screen)

Keep `Deck.tsx` mechanics (1920x1080 stage scaled to fit, arrows, space, Home/End, `?s=N`, skip-to-end on key during animation, `useSlideAnim` with `data-r`, count-ups and whiskers). Restyle: stage background `--bg` with the grid, 96px padding, every slide = eyebrow + display headline (Archivo 125% 800 88px, key phrase in accent) + one large visual card (radius 32, padding 48). Body text minimum 28px, captions 20px mono. Footer on every slide: left mono "AEGIS · PROBLEM 9", right `N / 10`. Slides load results via `useResults`, and slides 2, 4, 6 load cases via `api.sim` (cached in `lib/simCache.ts`); on failure show the DataGate dashed card. Replace `Slide01..11` with `Slide01..10` below and update `slideList.tsx`.

1. Eyebrow "PROBLEM 9 · TEAMMEOWMAN". Headline "Check the call. / **Before it runs.**" Visual: right card with the Pipeline for case B (edited keyboard call via `api.verify`), auto-playing; left sub "An AI support agent is about to change a real order. Aegis checks the call first." Animation: headline lines rise, pipeline plays once.
2. "PROBLEM". "The call looks fine. / **It is still wrong.**" Visual: three cards in a row for case E: customer bubble (word-expanded quote, highlighted), call card (order #W5782623, backpack change), tool result MonoTag `SUCCESS` green. Mono caption "real conversation gpt-4.1, task 72; the tool accepted it". Animation: cards stagger in, then a red rule draws under "Charlotte, NC" in the call card.
3. "HOW OFTEN". "**388 of 2,640** writes / differ from the benchmark." Numbers from `real.all.nNonGold`, `meta.writesAccepted`. Visual: unit bar of `writesAccepted + writesErrored` squares (2,920 at 40 per column) colored gold-matching grey, non-gold accent, errored hatched; three StatTiles beneath (`nGoldMatching`, `nNonGold`, `writesErrored`). Caption: "Different is not the same as wrong. Some are valid alternatives; some are mistakes." Animation: squares fill column by column (0.8 s total), tiles count up.
4. "WHY CHECKS MISS IT". "Every ID was real. / **The order was not the one meant.**" Visual: case E's verdict as a checklist card: T0 and T1 passing rows with labels (exists, belongs to this customer, ID seen before, customer said yes, status pending), then the T2 row turning ASK with "Washington DC" vs "Charlotte, NC" in CompareCard. Animation: ticks appear 120 ms apart, final row flips amber.
5. "HOW IT WORKS". "Four questions, / **cheapest first.**" Visual: Pipeline in static explainer mode (no verdict, the four plain questions and sub captions) plus counts under each lane from `real.all.decidedAt` (T1 blocks 83, T2 allow 2,105, ask 448, block 4). Animation: lanes reveal left to right, token travels across.
6. "THE KEY IDEA". "The model only quotes. / **Code compares.**" Visual: three-step strip for case F: customer quote "the cheapest air purifier you have" to slot MonoTag `selector: cheapest` to database lookup "$492.65 picked, $473.43 available" to ASK. Caption: "Demo uses a fixed vocabulary; the Qwen variant (`sampled.extractorModel`) may only return quotes that appear in the customer's words, code drops anything else." Animation: arrows draw (DrawSVG) step by step.
7. "LIKE PRE-TRADE RISK". "Pre-trade risk checks / **for agent actions.**" Visual: two-column mapping card (rows from BUILD_SPEC D2) plus three StatTiles: p50, p95, p99 from `latency` with n. Animation: rows slide in pairwise, tiles count up.
8. "SYNTHETIC EDITS". "Same customer, wrong record: / **caught {same_user_swap aegis_full}.**" Visual: RecallChart at slide scale. Caption: "tool alone {tool_checks}; synthetic edits, not real mistakes". Animation: bars grow, then whiskers.
9. "REAL CALLS, TEST SPLIT". "It mostly asks. / **It rarely blocks.**" Visual: four StatTiles with intervals from `real.test`: goldMatching.any, goldMatching.block, nonGold.any, nonGold.block; below, the cost vs catch dumbbell. Caption: "Asking on a correct call costs one confirmation. Matching the benchmark is not the same as correct."
10. "LIMITS AND FINDINGS". "What we found. / **What we cannot claim.**" Visual: left card four findings StatTiles (identity exchanges, policy-order calls, drifted tasks, replay mismatches); right card list: "Offline replay, simulated customers", "No claim about task success", "Edits are synthetic", "Language model results are on a sample of {nGoldMatching + nNonGold}", "Careful review tier is not built". Animation: tiles count up, list rows stagger.

Delete `components/slides/tokens.ts` (use CSS variables), keep `Count.tsx`, `IntervalBar.tsx` only if `components/ui` versions do not replace them (prefer replacing).

## 6. GSAP choreography

All via `lib/gsap.ts` `withMotion(k => ...)` inside `useGSAP` with `scope`; multiply durations by k; under reduced motion every element renders in its final state and the grid drift stops.
- Load (all screens): cards `from {y: 16, opacity: 0}` 0.5 s, stagger 0.06, `power2.out`; hero lines 0.7 s, second line 0.1 s later.
- Case change: Flip the selected case card highlight; conversation crossfade 0.2 s.
- Pipeline play (total about 2.4 s): token moves from Agent into T0 (0.35 s), lane checks tick in with stagger 0.06 s (glyph scale 0.6 to 1), lane border flashes allow-green for 0.2 s when all pass, token advances. At `decidedAt` with ASK/BLOCK: lane border goes tone colour, token shakes 2px twice, then returns to Agent along the track (0.5 s) while later lanes fade to `--skip`. ALLOW: token reaches Database, node fills green.
- Then: compare row slides in, the mismatched value's underline draws (scaleX 0 to 1, 0.4 s), and a DrawSVG connector path draws from the row's left edge to the highlighted `<mark>` in the conversation (overlay SVG `position: fixed`, recomputed on scroll and resize, hidden when either end is off screen); the mark pulses once.
- Verdict: badge pops (scale 0.9 to 1, 0.3 s, `back.out(2)`), reason types at 40 chars per second (instant on click or reduced motion).
- Stat tiles: count up 0.9 s, `power1.out`, tabular numbers so width is stable.
- Results: bars grow from 0 (0.6 s, stagger 0.04), whiskers draw after (0.3 s), dumbbell lines draw then dots pop, funnel segments grow left to right. Trigger once when 30% visible (IntersectionObserver, no ScrollTrigger needed).
- Break it: the changed call row flashes accent-soft 0.6 s, then the pipeline replays.

## 7. Build order (frontend/ only)

1. Fonts and tokens: install packages (section 1); create `app/tokens.css`; rewrite `app/globals.css` (keep a `/* legacy aliases for /audit */` block defining `--allow-tint --ask-tint --block-tint` as the soft tones, `--hair: var(--line)`, `--surface: var(--well)`, `--white: #fff`, `--prov: var(--accent)`, `--idle: var(--skip)`, `--radius: 10px`, `--bar-h: 56px`, `--fs-12: 12px`, `--fs-16: 16px`; reset, body grid background, container, type classes `.display .h2 .eyebrow .mono-cap .stat`); `app/layout.tsx` imports fonts, renders `components/shell/Nav.tsx` (new). Done: `npm run typecheck -w frontend` passes.
2. Delete: `app/replay/`, `app/lab/`, `components/lab/`, `components/evidence/`, `components/results/`, `components/shell/` (replaced by `Nav.tsx`), hooks `useReplayCursor`, `useSimSummaries`, `useSimulate`, `useStepEvidence`, `useStepKeys`, `useSims`, `lib/pacing.ts`, `lib/mutations.ts`, and in `components/replay/` and `components/rail/` every file except the ones `/audit` imports. `/audit` must keep working, so keep exactly: `components/audit/*`, `app/audit/*`, `hooks/useAudit.ts`, `hooks/useLabeller.ts`, `lib/labels.ts`, `lib/links.ts`, `components/common/*` (all of it), `components/rail/CallCard.tsx` with `rail.module.css`, `components/replay/MessageRow.tsx`, `QuoteText.tsx`, `ToolResult.tsx`, `replay.module.css`. After deleting, run typecheck and restore any further file it reports missing for `/audit`. Keep `lib/api.ts`, `ids.ts`, `records.ts`, `provenance.ts`, `evidence.ts`, `format.ts`, `gsap.ts`, `simCache.ts`, `recordCards.ts`, hooks `useAsync`, `useSim`, `useResults`, `useVerify`. New code never imports from `components/common`, `rail` or `replay` (copy `CountUp` logic into `components/ui/CountUp.tsx`). The old rail/replay CSS uses old tokens; restyling `/audit` is out of scope. Add redirects in `next.config.ts`. Done: typecheck passes.
3. `components/ui/`: `Card`, `Eyebrow`, `MonoTag`, `StatTile`, `Segmented`, `DecisionBadge`, `IntervalBar`, plus `ui.module.css`. Done: typecheck.
4. `lib/cases.ts`, `lib/plain.ts` (tool names, tier questions, mutation names, word-expanding `expandQuote(text, start, end)`), `lib/callView.ts` (readable rows from args plus `recordBook`). Done: typecheck.
5. `components/ui/Chat.tsx` with scrubber and play; `components/ui/CallCard.tsx`; `components/ui/Pipeline.tsx`; `components/ui/CompareCard.tsx`; `components/ui/VerdictCard.tsx`; `components/demo/BreakIt.tsx`, `CaseStrip.tsx`, `DemoView.tsx`, `Connector.tsx`, `demo.module.css`; `app/page.tsx` renders hero plus `DemoView`. Done: typecheck and `npm run build -w frontend`.
6. Results: `components/ui/RecallChart.tsx`, `components/results/Dumbbell.tsx`, `TierFunnel.tsx`, `Findings.tsx`, `RuleTable.tsx`, `ResultsView.tsx`, `results.module.css`; `app/results/page.tsx`. Done: build.
7. Slides: rewrite `slides.module.css`, `SlideFrame.tsx`, the ten slide files, `slideList.tsx`; reuse ui components with a `size="slide"` prop (StatTile 96px numbers, RecallChart larger fonts). Done: build.
8. Animations pass (section 6) in each component. Done: build.
9. Self check: `grep -rnP "[\x{2013}\x{2014}]" frontend/app frontend/components frontend/lib` returns nothing.

Acceptance checklist:
- Every number on `/`, `/results`, `/ppt` comes from `/api/results`, `/api/sims` or a verdict; grep shows no hard-coded percentages or counts in components (the case table IDs and preset args are the only literals).
- All grids use `minmax(0,1fr)`, cards have `min-width: 0`, no fixed width sum exceeds 1216px at 1280 (container 1280 minus 64): 400 + 24 + right column.
- No em or en dashes; no emoji.
- `prefers-reduced-motion: reduce` shows final states and stops the background drift.
- 404 and network error states render the dashed card, never zeros.
- Copy never says "hallucination", "task success" or "correct" for gold-matching calls; the language model is named from `sampled.extractorModel`.
- Keyboard: case strip and Break it buttons are focusable buttons; scrubber handle responds to arrow keys.

## 8. Risks and cuts

Risks: DrawSVG connector across a scrolling sticky column (fragile, keep isolated in `Connector.tsx`); quote location failing for curly apostrophes (normalise `’` to `'` on both sides before matching); `/api/sims/:id` takes 1 to 4 ms per write plus file load, fine; a Break it preset whose verdict drifts if rules change (the button shows whatever the API returns, never a stored verdict).

Cut in this order if short of time: (1) the DrawSVG connector (keep the highlight pulse); (2) the dumbbell (show those numbers as two StatTiles); (3) slide animations beyond the shared `useSlideAnim`; (4) the scrubber drag (keep Back, Play, Next); (5) the background drift. Never cut: case strip, readable call card, Pipeline, CompareCard, verdict reason, Results tiles and RecallChart, honesty lines.
