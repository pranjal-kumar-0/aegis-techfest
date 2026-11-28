/**
 * Plain-language names and text helpers shared by the product, results and slides.
 * Exports: TOOL_NAMES / toolName(tool), TIER_QUESTIONS, TIER_SUBS, MUTATION_ORDER,
 * MUTATION_NAMES, normalizeApostrophes(text), expandQuote(text, start, end) (grow a range to
 * whole words), findQuoteRange(message, quote) (locate an evidence quote, tolerant of curly
 * apostrophes and case, returned as a whole-word range or null).
 */
import type { MutationType, Tier } from "./api";

export const TOOL_NAMES: Record<string, string> = {
  exchange_delivered_order_items: "Exchange delivered items",
  modify_pending_order_items: "Change items on a pending order",
  cancel_pending_order: "Cancel a pending order",
  modify_pending_order_address: "Change shipping address",
  modify_pending_order_payment: "Change payment method",
  return_delivered_order_items: "Return delivered items",
  modify_user_address: "Change account address",
};

/** Plain tool name, falling back to the raw name with underscores as spaces. */
export const toolName = (tool: string): string => TOOL_NAMES[tool] ?? tool.replace(/_/g, " ");

export const TIER_QUESTIONS: Record<Tier, string> = {
  0: "Is it real?",
  1: "Is it allowed?",
  2: "Is it what they asked for?",
  3: "Careful review",
};

export const TIER_SUBS: Record<Tier, string> = {
  0: "IDs exist, well formed",
  1: "own order, right status, policy, ID came from user or a tool",
  2: "customer's words vs database record",
  3: "not built yet",
};

export const MUTATION_ORDER: MutationType[] = ["made_up_id", "other_user_record", "wrong_state", "changed_value", "same_user_swap", "identity_exchange"];

export const MUTATION_NAMES: Record<string, string> = {
  made_up_id: "Made-up ID",
  other_user_record: "Another customer's record",
  wrong_state: "Wrong order status",
  changed_value: "Changed value",
  same_user_swap: "Same customer, wrong record",
  identity_exchange: "Item for itself",
};

/** Curly apostrophes and quotes to straight ones. Same length, so offsets are preserved. */
export const normalizeApostrophes = (text: string): string => text.replace(/[‘’ʼ]/g, "'").replace(/[“”]/g, '"');

const WORD = /[\p{L}\p{N}]/u;
const isWordChar = (ch: string | undefined): boolean => ch !== undefined && ch !== "" && WORD.test(ch);

/** Grows [start, end) outward until neither edge cuts through a word. */
export function expandQuote(text: string, start: number, end: number): [number, number] {
  let s = Math.max(0, Math.min(start, text.length));
  let e = Math.max(s, Math.min(end, text.length));
  while (s > 0 && isWordChar(text[s - 1]) && isWordChar(text[s])) s--;
  while (e < text.length && isWordChar(text[e - 1]) && isWordChar(text[e])) e++;
  return [s, e];
}

/**
 * Finds an evidence quote inside a message. Quotes are fixed windows that may be lower
 * cased, cut mid word and use curly apostrophes, so both sides are normalised before the
 * search. Returns a whole-word [start, end) range in the original message, or null.
 */
export function findQuoteRange(message: string, quote: string): [number, number] | null {
  const q = normalizeApostrophes(quote).toLowerCase().trim();
  if (!q) return null;
  const hay = normalizeApostrophes(message).toLowerCase();
  if (hay.length !== message.length) return null;
  const at = hay.indexOf(q);
  if (at < 0) return null;
  return expandQuote(message, at, at + q.length);
}
