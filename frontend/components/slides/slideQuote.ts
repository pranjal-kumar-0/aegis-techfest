import type { Message, Verdict } from "@/lib/api";
import { expandedQuotes } from "@/lib/quotes";

/** First customer quote of the check with this id, expanded to whole words, or null. */
export function quoteOfCheck(verdict: Verdict, messages: Message[], callMsg: number, checkId: string): string | null {
  const check = verdict.checks.find((c) => c.id === checkId);
  if (!check) return null;
  return expandedQuotes(messages, callMsg, check)[0] ?? null;
}
