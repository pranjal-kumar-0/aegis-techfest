/**
 * Intent frame: what the user said, as cues with their own words. Built from user messages
 * only (never agent text). Every comparison against database records happens in code.
 */
import { loose } from "../text";
import type { StateView } from "../state";
import type { FrameRequest } from "./llm";

export type Quoted<T> = { value: T; quote: string };

export type ActionCue = "cancel" | "return" | "exchange" | "modify" | "address" | "payment";
export type PayType = "credit_card" | "gift_card" | "paypal";

export type Intent = {
  actions: Quoted<ActionCue>[];
  /** product names (database vocabulary) the user referred to */
  products: Quoted<string>[];
  payTypes: Quoted<PayType>[];
  payOriginal: Quoted<true> | null;
  reason: Quoted<"no longer needed" | "ordered by mistake"> | null;
  /** cities or states of the user's own orders that the user named */
  places: Quoted<string>[];
  selectors: Quoted<"cheapest" | "most_expensive">[];
  /** a limit on the whole bill, which makes a selector word a means and not the request */
  totalBudget?: Quoted<true> | null;
  /** vague comparatives: "bigger", "different", "upgrade" */
  vague: boolean;
  /** all user text, lowercased, for option value lookups */
  text: string;
  /** structured requests from the language model, grounded in the user's words; absent when not extracted */
  requests?: FrameRequest[];
};

const SNIP = 60;
const snippet = (text: string, i: number, len: number) => {
  const a = Math.max(0, i - 20);
  return text.slice(a, Math.min(text.length, i + len + SNIP - 20)).replace(/\s+/g, " ").trim();
};

function firstMatch(text: string, re: RegExp): { quote: string } | null {
  const m = re.exec(text);
  return m ? { quote: snippet(text, m.index, m[0].length) } : null;
}

const ACTION_RES: Record<ActionCue, RegExp> = {
  cancel: /\bcancel|no longer (need|want)|don'?t (need|want) (it|this|the|that)|changed my mind|ordered (it )?by mistake|by mistake/i,
  return: /\breturn|send (it |them )?back|\brefund/i,
  exchange: /\bexchange|\bswap|\breplace|switch (it|them|to|for)|different|instead|rather|\bchange|upgrade|another|other (one|size|color)/i,
  modify: /\bchange|\bmodify|\bupdate|\bswitch|different|instead|\bswap|\breplace|exchange|upgrade|rather|another|\bedit/i,
  address: /address|ship(ped|ping)? (it |them )?to|deliver(ed|y)? (it |them )?to|\bmove\b|\bmoving\b/i,
  payment: /\bpay(ment|ing)?\b|credit card|debit|\bcard\b|paypal|gift card|\bbill/i,
};

const PAY_RES: Record<PayType, RegExp> = {
  credit_card: /credit card|debit|\bvisa\b|mastercard|\bamex\b|american express|discover|(?<!gift )\bcard\b/i,
  gift_card: /gift ?card/i,
  paypal: /pay ?pal/i,
};

const ORIGINAL = /original (payment|method|form|card)|same (card|payment|method)|how (i|it was|they) paid|back to (the |my )?original|(the )?card (i|it was) (used|paid)/i;
const NO_LONGER = /no longer (need|want)|don'?t (need|want)|do not (need|want)|not needed|changed my mind|no need/i;
const MISTAKE = /by mistake|a mistake|accident|ordered (it )?wrong|didn'?t mean to|did not mean to|wrong order|mistakenly/i;
export const CHEAPEST = /cheapest|least expensive|lowest[ -]?(price|cost)|lowest[ -]priced|most affordable|budget (option|version|variant|model)s?/i;
export const PRICIEST = /most expensive|priciest|highest[ -]?(price|cost)|highest[ -]priced|most premium|premium (option|version|variant|model)s?/i;
/** The customer gave a limit on the whole bill ("total of $1150 or less", "bring it down to $113"), so "cheapest" is a means, not the ask. */
export const TOTAL_BUDGET = /\btotal\b[^.!?\n]{0,70}(\$|dollar|under|below|less than|or less|down to|budget|limit|exceed)|(bring|get|keep|drop|reduce)\b[^.!?\n]{0,30}\b(total|cost|price|bill)\b[^.!?\n]{0,30}(down|under|below|to)|\$\s?\d[\d,.]*\s*(or less|or under|or lower|max|at most|limit)|\b(budget|limit) (of|is)\b|within (a |my |the )?budget|not (to )?exceed|no more than \$|(under|below) \$\s?\d/i;
const VAGUE = /bigger|larger|smaller|different|another|upgrade|lighter|heavier|lower|higher|cheaper|better|more expensive|similar|other|instead/i;

/** Words a user would plausibly use for a product, from its catalog name. */
export function productAliases(name: string): string[] {
  const words = name.toLowerCase().split(/[\s-]+/).filter(Boolean);
  const last = words[words.length - 1] ?? "";
  const stem = (w: string) => (w.endsWith("s") && w.length > 3 ? w.slice(0, -1) : w);
  const out = new Set<string>([loose(name), stem(loose(name))]);
  if (last.length >= 4) out.add(stem(last));
  if (words.length > 1 && words[0] && words[0].length >= 5 && !["smart", "electric", "portable", "wireless", "digital"].includes(words[0])) out.add(stem(words[0]));
  return [...out].filter((x) => x.length >= 4);
}

/**
 * True when the text names the product, matching whole words only ("hose" is not in "those").
 * Runs of one to three words are joined and compared with each alias, singular or plural.
 */
export function aliasInText(text: string, productName: string): boolean {
  const al = new Set(productAliases(productName));
  const words = text.toLowerCase().split(/[^a-z0-9]+/).filter(Boolean);
  const stem = (w: string) => (w.endsWith("s") && w.length > 3 ? w.slice(0, -1) : w);
  for (let i = 0; i < words.length; i++) {
    let joined = "";
    for (let n = 0; n < 3 && i + n < words.length; n++) {
      joined += words[i + n];
      if (al.has(joined) || al.has(stem(joined)) || al.has(joined.replace(/ves$/, "f"))) return true;
    }
  }
  return false;
}

export function extractIntent(userTexts: string[], state: StateView, sessionUser: string | undefined): Intent {
  const text = userTexts.join("\n").toLowerCase();
  const intent: Intent = {
    actions: [], products: [], payTypes: [], payOriginal: null, reason: null, places: [], selectors: [], vague: VAGUE.test(text), text,
  };

  for (const [a, re] of Object.entries(ACTION_RES) as [ActionCue, RegExp][]) {
    const m = firstMatch(text, re);
    if (m) intent.actions.push({ value: a, quote: m.quote });
  }

  const looseText = loose(text);
  for (const p of Object.values(state.base.db.products)) {
    const hit = aliasInText(text, p.name) ? productAliases(p.name).find((al) => looseText.includes(al)) : undefined;
    if (hit) {
      const i = text.replace(/[^a-z0-9 ]/g, "").indexOf(hit);
      intent.products.push({ value: p.name, quote: snippet(text, Math.max(0, i), hit.length) });
    }
  }

  for (const [t, re] of Object.entries(PAY_RES) as [PayType, RegExp][]) {
    const m = firstMatch(text, re);
    if (m) intent.payTypes.push({ value: t, quote: m.quote });
  }
  const orig = firstMatch(text, ORIGINAL);
  if (orig) intent.payOriginal = { value: true, quote: orig.quote };

  const nl = firstMatch(text, NO_LONGER);
  const mk = firstMatch(text, MISTAKE);
  if (nl && !mk) intent.reason = { value: "no longer needed", quote: nl.quote };
  else if (mk && !nl) intent.reason = { value: "ordered by mistake", quote: mk.quote };

  const ch = firstMatch(text, CHEAPEST);
  if (ch) intent.selectors.push({ value: "cheapest", quote: ch.quote });
  const pr = firstMatch(text, PRICIEST);
  if (pr) intent.selectors.push({ value: "most_expensive", quote: pr.quote });

  const tb = firstMatch(text, TOTAL_BUDGET);
  intent.totalBudget = tb ? { value: true, quote: tb.quote } : null;

  const user = sessionUser ? state.getUser(sessionUser) : undefined;
  const seen = new Set<string>();
  for (const oid of user?.orders ?? []) {
    const o = state.getOrder(oid);
    if (!o) continue;
    for (const place of [o.address.city, o.address.state === "" ? "" : o.address.state]) {
      if (!place || place.length < 4 || seen.has(place)) continue;
      const i = text.indexOf(place.toLowerCase());
      if (i >= 0) {
        seen.add(place);
        intent.places.push({ value: place, quote: snippet(text, i, place.length) });
      }
    }
  }
  return intent;
}
