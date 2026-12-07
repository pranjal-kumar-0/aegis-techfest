/** Where a value was first seen, and where a user quote sits in the transcript. */
import type { Message } from "./api";

const norm = (s: string): string => s.toLowerCase().replace(/\s+/g, " ");

/**
 * First message before `before` whose user text or tool result contains `value`.
 * Order IDs are also matched without the leading # since users often type them that way.
 */
export function firstSeen(messages: Message[], before: number, value: string): number | null {
  const needles = value.startsWith("#") ? [value, value.slice(1)] : [value];
  const end = Math.min(before, messages.length);
  for (let i = 0; i < end; i++) {
    const m = messages[i];
    if (!m || m.role === "assistant") continue;
    if (m.role === "tool" && m.error) continue;
    if (needles.some((n) => m.content.includes(n))) return i;
  }
  return null;
}

/** Latest user message before `before` that contains the quote (case and spacing ignored). */
export function findQuote(messages: Message[], before: number, quote: string): number | null {
  const q = norm(quote).trim();
  if (!q) return null;
  for (let i = Math.min(before, messages.length) - 1; i >= 0; i--) {
    const m = messages[i];
    if (m?.role === "user" && norm(m.content).includes(q)) return i;
  }
  return null;
}

/** Character range of the quote inside a message text, for highlighting. */
export function quoteRange(text: string, quote: string): [number, number] | null {
  const lower = text.toLowerCase();
  const q = quote.toLowerCase().trim();
  let at = lower.indexOf(q);
  if (at >= 0) return [at, at + q.length];
  // tolerate collapsed whitespace by matching on the first 24 characters
  const head = q.slice(0, 24);
  at = head ? lower.indexOf(head) : -1;
  return at >= 0 ? [at, Math.min(text.length, at + q.length)] : null;
}
