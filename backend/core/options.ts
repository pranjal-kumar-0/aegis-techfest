/**
 * Structured view of catalog items for comparison with the customer's words.
 * An item resolves to (product, options, price). The customer only constrains the options
 * they named; every other option is free. Pure code, no model.
 */
import type { StateView } from "./state";
import type { Product, Variant } from "./types";

export type ResolvedItem = { itemId: string; product: Product; options: Record<string, string>; price: number; available: boolean };

export function resolveItem(state: StateView, itemId: string): ResolvedItem | undefined {
  const hit = state.getItem(itemId);
  return hit ? { itemId, product: hit.product, options: hit.variant.options, price: hit.variant.price, available: hit.variant.available } : undefined;
}

/** Spellings that mean the same option value in this catalog. Order matters: first match wins. */
const SYNONYMS: [RegExp, string][] = [
  [/\bgray\b/g, "grey"],
  [/\bliters?\b|\blitres?\b/g, "l"],
  [/\bmillilit(er|re)s?\b/g, "ml"],
  [/\bfeet\b|\bfoot\b/g, "ft"],
  [/\binches\b|\binch\b/g, "inch"],
  [/\bhours?\b|\bhrs?\b/g, "hours"],
  [/\bextra large\b|\bx[- ]?large\b/g, "xl"],
  [/\bdouble extra large\b/g, "xxl"],
  [/\bgoogle home\b/g, "google assistant"],
  [/(?<!amazon )\balexa\b/g, "amazon alexa"],
  [/(?<!apple )\bhomekit\b/g, "apple homekit"],
  [/\bwifi\b/g, "wi fi"],
];

const UNITS = /(\d) (l|ml|ft|inch|hours|gb|tb|mp|w|mah|bar|x|p|degrees|cups?|pieces?)\b/g;

/** Lowercase, apply synonyms, keep words apart, glue numbers to their unit. "1.5 Liters" and "1.5L" agree. */
export function normText(s: string): string {
  let t = s.toLowerCase().replace(/(\d)-(inch)/g, "$1 $2").replace(/-/g, " ");
  for (const [re, to] of SYNONYMS) t = t.replace(re, to);
  return t.replace(/[^a-z0-9. ]/g, " ").replace(/\s+/g, " ").replace(UNITS, "$1$2").trim();
}

/** One option value in comparable form. */
export const normOption = (v: string): string => normText(v);

export const optionEquals = (a: string, b: string) => normOption(a) === normOption(b);

/** Generic words that name no particular variant when they show up in free text. */
const TOO_GENERIC = new Set(["yes", "no", "none", "low", "high", "medium", "plain", "custom", "fixed", "half", "full", "basic", "manual", "standard", "small", "large", "wood", "metal", "gas", "electric"]);

/** Option values that are safe to look for in free text. */
export function searchable(value: string): boolean {
  const n = normOption(value);
  return n.replace(/ /g, "").length >= 3 && !TOO_GENERIC.has(n) && !/^\d{1,2}$/.test(n);
}

/** Words that mark a value as a reference point, not a target: "instead of animals", "than 500ml". */
const DELTA = new Set(["more", "fewer", "less", "additional", "extra"]);

/**
 * True when `value` appears in `text` as whole words (same normalisation on both sides) in a
 * position where it is a target. A value after "instead of" or "than", or a number followed by
 * "more" or "fewer", is a reference to what the customer has now, not what they want.
 */
export function mentions(text: string, value: string): boolean {
  if (!searchable(value)) return false;
  const words = normText(text).split(" ");
  const v = normOption(value).split(" ");
  for (let i = 0; i + v.length <= words.length; i++) {
    if (!v.every((w, j) => words[i + j] === w)) continue;
    const before = words.slice(Math.max(0, i - 2), i);
    const after = words[i + v.length];
    const prev = words[i - 1];
    const ref = (prev !== undefined && ["instead", "than", "over", "not", "from", "versus", "vs", "without", "current", "currently", "original", "existing"].includes(prev)) || (before[0] === "instead" || before[0] === "rather") || (prev === "of" && before[0] === "instead");
    const delta = after !== undefined && DELTA.has(after);
    if (!ref && !delta) return true;
  }
  return false;
}

/** Option values of this product's catalog that the customer's text names, grouped by option key. */
export function namedOptions(product: Product, text: string): Record<string, Set<string>> {
  const out: Record<string, Set<string>> = {};
  const seen = new Set<string>();
  for (const v of Object.values(product.variants)) {
    for (const [k, val] of Object.entries(v.options)) {
      const id = `${k}\u0000${val}`;
      if (seen.has(id)) continue;
      seen.add(id);
      if (mentions(text, val)) (out[k] ??= new Set()).add(val);
    }
  }
  return out;
}

/** In-stock variants of the product that keep every option the customer named for `constraint`. */
export function siblings(product: Product, constraint: Record<string, string>): Variant[] {
  return Object.values(product.variants).filter((v) => v.available && Object.entries(constraint).every(([k, val]) => v.options[k] !== undefined && optionEquals(v.options[k]!, val)));
}
