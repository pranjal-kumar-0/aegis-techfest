import type { Highlight } from "@/lib/links";
import { quoteRange } from "@/lib/provenance";
import s from "./replay.module.css";

/** Message text with the user quotes a verdict relies on marked in place. */
export function QuoteText({ text, highlights }: { text: string; highlights?: Highlight[] }) {
  const h = highlights?.[0];
  const range = h ? quoteRange(text, h.quote) : null;
  if (!h || !range) return <>{text}</>;
  const [a, b] = range;
  return (
    <>
      {text.slice(0, a)}
      <mark className={s.quote} data-tone={h.tone}>
        {text.slice(a, b)}
      </mark>
      {text.slice(b)}
    </>
  );
}
