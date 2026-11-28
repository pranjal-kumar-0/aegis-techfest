/** Lines between the console columns and the transcript, derived from the step and its verdict. */
import type { Message, SimStep } from "./api";
import { argIds } from "./ids";
import { findQuote, firstSeen } from "./provenance";
import type { Finding, Tone } from "./evidence";
import { rowAnchor, type RecordCard } from "./recordCards";

export type LinkKind = "prov" | Tone;
export type Link = { id: string; from: string; to: number; kind: LinkKind };
export type Highlight = { quote: string; tone: Tone };

export const argAnchor = (path: string) => `arg:${path}`;
export const findingAnchor = (checkId: string) => `finding:${checkId}`;

export function provenance(step: SimStep, messages: Message[]) {
  const links: Link[] = [];
  const ungrounded: string[] = [];
  for (const a of argIds(step.args)) {
    const at = firstSeen(messages, step.msg, a.value);
    if (at === null) ungrounded.push(a.path);
    else links.push({ id: `prov:${a.path}`, from: argAnchor(a.path), to: at, kind: "prov" });
  }
  return { links, ungrounded };
}

function rowFor(f: Finding, cards: RecordCard[]): string | null {
  for (const c of cards) {
    for (const r of c.rows) {
      if (r.field && f.fields.includes(r.field)) return rowAnchor(c.anchor, r.key);
    }
    if (f.ids.includes(c.id)) return c.anchor;
  }
  return null;
}

export function mismatches(step: SimStep, messages: Message[], fs: Finding[], cards: RecordCard[]) {
  const links: Link[] = [];
  const highlights = new Map<number, Highlight[]>();
  for (const f of fs) {
    f.quotes.forEach((q, i) => {
      const at = findQuote(messages, step.msg, q);
      if (at === null) return;
      const from = rowFor(f, cards) ?? findingAnchor(f.check.id);
      links.push({ id: `mm:${f.check.id}:${i}`, from, to: at, kind: f.tone });
      highlights.set(at, [...(highlights.get(at) ?? []), { quote: q, tone: f.tone }]);
    });
  }
  return { links, highlights };
}
