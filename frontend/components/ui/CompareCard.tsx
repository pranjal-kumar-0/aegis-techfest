"use client";
/**
 * "What they meant vs what the call does". Two columns with a centre rule.
 * Props:
 *  - verdict: Verdict | null (null shows a waiting state)
 *  - messages / callMsg: transcript and index of the call, used to show quotes as whole words
 *  - curated?: { said, has, note? } the case's hand written first row. Pass it only while the
 *    verdict is the recorded one; leave it out after Break it and the rows come from the checks
 *    (quote on the left, check message without the quote on the right)
 *  - playKey? / delay?: the row slides in and the mismatch underline draws when playKey changes,
 *    after `delay` seconds (default 0)
 *  - size?: "default" | "slide"
 * The first row carries data-connect-source, the anchor the Connector draws from.
 */
import { useRef } from "react";
import type { Check, Message, Verdict } from "@/lib/api";
import { quotesOf, toneOf } from "@/lib/evidence";
import { expandedQuotes, stripUserQuote } from "@/lib/quotes";
import { gsap, useGSAP, withMotion } from "@/lib/gsap";
import { Card } from "./Card";
import s from "./CompareCard.module.css";

export type CompareCardProps = {
  verdict: Verdict | null;
  messages: Message[];
  callMsg: number;
  curated?: { said: string; has: string };
  playKey?: number;
  delay?: number;
  size?: "default" | "slide";
};

type Tone = "allow" | "ask" | "block";
type Row = { key: string; said: string | null; has: string; tone: Tone; headline: boolean };

function rowsFor(p: CompareCardProps, tone: Tone): Row[] {
  const { verdict, curated, messages, callMsg } = p;
  if (!verdict) return [];
  if (curated) return [{ key: "curated", said: curated.said, has: curated.has, tone, headline: true }];
  const rows: Row[] = [];
  const fromCheck = (c: Check, rowTone: Tone): Row => {
    const q = expandedQuotes(messages, callMsg, c);
    return { key: c.id, said: q.length ? q.map((x) => `"${x}"`).join(" and ") : null, has: stripUserQuote(c.message), tone: rowTone, headline: false };
  };
  for (const c of verdict.checks) {
    const t = toneOf(c.status);
    if (t) rows.push(fromCheck(c, t));
  }
  if (!rows.length) {
    const ok = verdict.checks.find((c) => c.id === "t2.action" && quotesOf(c).length) ?? verdict.checks.find((c) => c.tier === 2 && quotesOf(c).length);
    if (ok) {
      const r = fromCheck(ok, "allow");
      rows.push({ ...r, has: ok.label });
    }
  }
  return rows;
}

export function CompareCard(props: CompareCardProps) {
  const { verdict, curated, playKey = 0, delay = 0, size = "default" } = props;
  const root = useRef<HTMLDivElement>(null);
  const tone: Tone = verdict?.decision === "ALLOW" ? "allow" : verdict?.decision === "BLOCK" ? "block" : "ask";
  const rows = rowsFor(props, tone);

  useGSAP(
    () => {
      withMotion((k) => {
        const el = root.current;
        if (!k || !el) return;
        const rs = el.querySelectorAll("[data-crow]");
        const lines = el.querySelectorAll("[data-underline]");
        if (!rs.length) return;
        gsap.set(rs, { opacity: 0, x: -14 });
        gsap.set(lines, { scaleX: 0, transformOrigin: "0 50%" });
        const tl = gsap.timeline({ delay });
        tl.to(rs, { opacity: 1, x: 0, duration: 0.4, stagger: 0.08, ease: "power2.out" });
        tl.to(lines, { scaleX: 1, duration: 0.4, ease: "power2.out" }, ">-0.05");
      });
    },
    { scope: root, dependencies: [playKey, verdict] },
  );

  return (
    <Card eyebrow="What they meant vs what the call does" pad={size === "slide" ? 40 : 24} className={size === "slide" ? s.slide : undefined}>
      <div ref={root} className={s.root}>
        <div className={s.cols}>
          <div className={s.colHead}><i className={`${s.dot} ${s.dotAccent}`} />Customer said</div>
          <div />
          <div className={s.colHead}><i className={`${s.dot} ${s.dotInk}`} />Database says</div>
        </div>
        {!verdict ? (
          <p className={s.wait}>Waiting for the call. Play the conversation or jump to the call.</p>
        ) : rows.length === 0 ? (
          <p className={s.wait}>No customer quote was needed for this decision.</p>
        ) : (
          rows.map((r, i) => (
            <div key={r.key} className={`${s.row} ${s[`row_${r.tone}`]}`} data-crow data-connect-source={i === 0 ? "" : undefined}>
              <div className={`${s.said} ${r.headline ? s.head : ""} ${r.said ? "" : s.none}`}>{r.said ?? "nothing said about this"}</div>
              <div className={`${s.mid} ${s[`mid_${r.tone}`]}`} aria-label={r.tone === "allow" ? "matches" : "does not match"}>
                {r.tone === "allow" ? (
                  <svg width="18" height="18" viewBox="0 0 18 18" aria-hidden="true"><path d="m4 9.4 3.2 3.2L14 5.6" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" /></svg>
                ) : (
                  <svg width="18" height="18" viewBox="0 0 18 18" aria-hidden="true"><path d="M4 6.5h10M4 11.5h10M12.5 3.5l-7 11" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" /></svg>
                )}
              </div>
              <div className={`${s.has} ${r.headline ? s.head : ""}`}>
                <span className={s.hasText}>{r.has}</span>
                {r.tone !== "allow" ? <i className={`${s.underline} ${s[`ul_${r.tone}`]}`} data-underline /> : null}
              </div>
            </div>
          ))
        )}
      </div>
    </Card>
  );
}
