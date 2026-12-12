"use client";
import { Accent, SlideFrame } from "./SlideFrame";
import { SlideCard } from "./SlideCard";
import { Label } from "./Quote";
import { useSlideAnim } from "./useSlideAnim";
import v from "./visuals.module.css";

const MISSES = [
  "Wrong tool: cancel when the customer wanted modify, return or exchange",
  "Wrong order",
  "Wrong variant of the right product",
  "Partial or extra items",
  "Wrong payment method",
];

const NEXT = [
  "Done: option checks against the catalog",
  "Done: cancel and typed order checks",
  "Dropped: item count check, it flagged too many good calls",
  "Done: rules tuned on the 74-task train split",
  "Done: reported once on the 40-task test split",
];

/** Miss patterns in plain words, then the fixes we tried. */
export function Slide09Misses() {
  const ref = useSlideAnim(true, ({ tl, q }) => {
    tl.from(q("[data-limit]"), { opacity: 0, x: 40, duration: 0.4, stagger: 0.08 }, 0.7);
  });
  return (
    <SlideFrame rootRef={ref} eyebrow="Where it fails" lines={["What it misses.", <Accent key="a">What we tried.</Accent>]}>
      <div className={v.twoCols}>
        <SlideCard data-r>
          <Label>What it misses</Label>
          <ul className={v.limits}>
            {MISSES.map((t) => (
              <li key={t} data-limit>{t}</li>
            ))}
          </ul>
        </SlideCard>
        <SlideCard data-r>
          <Label>Fixes tried</Label>
          <ul className={v.limits}>
            {NEXT.map((t) => (
              <li key={t} data-limit>{t}</li>
            ))}
          </ul>
        </SlideCard>
      </div>
    </SlideFrame>
  );
}
