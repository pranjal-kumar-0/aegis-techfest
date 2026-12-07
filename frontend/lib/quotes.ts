/**
 * Locates the customer quotes a verdict relies on inside the transcript.
 * Exports: Mark ({ msg, start, end, tone, checkId, primary }), verdictMarks(messages, before,
 * verdict) (whole-word highlight ranges for every check quote, at most one primary mark),
 * expandedQuotes(messages, before, check) (the quotes of one check as whole-word text) and
 * stripUserQuote(message) (removes the `user said "..."` segment from a check message).
 */
import type { Check, Message, Verdict } from "./api";
import { quotesOf, toneOf } from "./evidence";
import { findQuoteRange } from "./plain";

export type MarkTone = "accent" | "ask" | "block";
export type Mark = { msg: number; start: number; end: number; tone: MarkTone; checkId: string; primary: boolean };

type Hit = { msg: number; start: number; end: number; text: string };

/** Latest customer message before `before` that contains the quote, as a whole-word range. */
function locate(messages: Message[], before: number, quote: string): Hit | null {
  for (let i = Math.min(before, messages.length) - 1; i >= 0; i--) {
    const m = messages[i];
    if (m?.role !== "user") continue;
    const r = findQuoteRange(m.content, quote);
    if (r) return { msg: i, start: r[0], end: r[1], text: m.content.slice(r[0], r[1]) };
  }
  return null;
}

export function expandedQuotes(messages: Message[], before: number, check: Check): string[] {
  return quotesOf(check).map((q) => locate(messages, before, q)?.text ?? q.trim());
}

export function verdictMarks(messages: Message[], before: number, verdict: Verdict): Mark[] {
  const marks: Mark[] = [];
  const failing = verdict.checks.filter((c) => toneOf(c.status));
  // failing checks first, so an overlapping passing quote never hides the one that matters
  const withQuotes = verdict.checks.filter((c) => quotesOf(c).length > 0).sort((a, b) => Number(Boolean(toneOf(b.status))) - Number(Boolean(toneOf(a.status))));
  const primaryCheck = failing.find((c) => quotesOf(c).length > 0) ?? withQuotes.find((c) => c.id === "t2.action") ?? withQuotes[0];
  for (const c of withQuotes) {
    const tone: MarkTone = toneOf(c.status) ?? "accent";
    for (const q of quotesOf(c)) {
      const hit = locate(messages, before, q);
      if (!hit) continue;
      if (marks.some((m) => m.msg === hit.msg && hit.start < m.end && hit.end > m.start)) continue;
      marks.push({ msg: hit.msg, start: hit.start, end: hit.end, tone, checkId: c.id, primary: false });
    }
  }
  const primary = marks.find((m) => m.checkId === primaryCheck?.id);
  if (primary) primary.primary = true;
  return marks.sort((a, b) => a.msg - b.msg || a.start - b.start);
}

const USER_QUOTE = /\buser (?:said|named):? "[^"]*"[;,:]?\s*/gi;

/** Check message without the customer quote, e.g. `this order ships to Charlotte, NC`. */
export function stripUserQuote(message: string): string {
  const out = message.replace(USER_QUOTE, "").trim();
  return out || message;
}

/** Check message with each raw 70 character quote swapped for its whole-word version. */
export function displayMessage(messages: Message[], before: number, check: Check): string {
  let text = check.message;
  for (const q of quotesOf(check)) {
    const full = locate(messages, before, q)?.text;
    if (full && full !== q) text = text.split(q).join(full);
  }
  return text;
}
