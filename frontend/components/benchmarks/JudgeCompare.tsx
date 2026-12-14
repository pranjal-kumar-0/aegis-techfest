"use client";
/**
 * Plain LLM judge versus Aegis on the same sampled writes, read live from results.json key
 * "sampled" through useResults. Two groups (writes that match the benchmark, other writes),
 * one bar each for the judge and Aegis showing the share flagged or blocked, with the 95%
 * interval as text beside the bar. Bars grow once when visible; reduced motion shows the final state.
 * Renders nothing when the sample is absent.
 */
import { useRef } from "react";
import type { Interval } from "@/lib/api";
import { useResults } from "@/hooks/useResults";
import { gsap, useGSAP, withMotion } from "@/lib/gsap";
import { onceVisible, pct } from "@/lib/inView";
import { Card } from "@/components/ui";
import s from "./judgeCompare.module.css";

type Bar = { key: string; name: string; i: Interval; aegis: boolean };
type Group = { key: string; label: string; bars: Bar[] };

export function JudgeCompare() {
  const sampled = useResults().data?.sampled;
  const root = useRef<HTMLDivElement>(null);
  const jt = sampled?.systems.judge_transcript;
  const ag = sampled?.systems.aegis_llm;
  const sig = jt && ag ? [jt.goldMatching.any.est, jt.nonGold.any.est, ag.goldMatching.any.est, ag.nonGold.any.est].join("|") : "";

  useGSAP(
    () => {
      const el = root.current;
      if (!el) return;
      return withMotion((k) => {
        if (!k) return;
        const bars = el.querySelectorAll("[data-jbar]");
        const whiskers = el.querySelectorAll("[data-jrange]");
        gsap.set(bars, { scaleX: 0 });
        gsap.set(whiskers, { opacity: 0 });
        const tl = gsap.timeline({ paused: true });
        tl.to(bars, { scaleX: 1, duration: 0.7, stagger: 0.1, ease: "power2.out" });
        tl.to(whiskers, { opacity: 1, duration: 0.3 }, ">-0.1");
        return onceVisible(el, () => void tl.play());
      });
    },
    { scope: root, dependencies: [sig] },
  );

  if (!sampled || !jt || !ag) return null;

  const groups: Group[] = [
    {
      key: "gold",
      label: `Writes that match the benchmark's expected action (n=${sampled.nGoldMatching})`,
      bars: [
        { key: "j", name: "AI judge", i: jt.goldMatching.any, aegis: false },
        { key: "a", name: "Aegis", i: ag.goldMatching.any, aegis: true },
      ],
    },
    {
      key: "other",
      label: `Other writes (n=${sampled.nNonGold})`,
      bars: [
        { key: "j", name: "AI judge", i: jt.nonGold.any, aegis: false },
        { key: "a", name: "Aegis", i: ag.nonGold.any, aegis: true },
      ],
    },
  ];
  const overlap = jt.nonGold.any.lo <= ag.nonGold.any.hi && ag.nonGold.any.lo <= jt.nonGold.any.hi;
  const total = sampled.nGoldMatching + sampled.nNonGold;
  const judge = sampled.judgeModel.split("/").pop();

  return (
    <Card title="Same writes, plain LLM judge vs Aegis">
      <p className={s.cap}>
        {total} sampled writes, judge {judge}. The AI judge is one model asked "allow or block?" with no rules. Bars show the share flagged or blocked; the grey range is the 95% interval{overlap ? ", and they overlap on other writes" : ""}.
      </p>
      <div ref={root} className={s.groups}>
        {groups.map((g) => (
          <div key={g.key} className={s.group}>
            <p className={s.glabel}>{g.label}</p>
            {g.bars.map((b) => (
              <div key={b.key} className={s.row}>
                <span className={s.name}>{b.name}</span>
                <div
                  className={s.track}
                  role="img"
                  aria-label={`${b.name}, ${g.label}: ${pct(b.i.est)}, 95% interval ${pct(b.i.lo)} to ${pct(b.i.hi)}`}
                >
                  <div data-jbar className={`${s.bar} ${b.aegis ? s.aegis : s.judge}`} style={{ width: `${b.i.est * 100}%` }}>
                    <b>{pct(b.i.est)}</b>
                  </div>
                  <span data-jrange className={s.range} style={{ left: `calc(${b.i.est * 100}% + 10px)` }}>{`${Math.round(b.i.lo * 100)} to ${Math.round(b.i.hi * 100)}`}</span>
                </div>
              </div>
            ))}
          </div>
        ))}
      </div>
      <p className={s.foot}>Other published systems use different benchmarks and metrics, so they are not shown here.</p>
    </Card>
  );
}
