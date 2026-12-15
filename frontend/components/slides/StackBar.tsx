/**
 * One horizontal bar split into parts, with a legend underneath. Props: parts ({key, n, tone,
 * label, text}), columns (legend columns). Each part is marked data-grow so the slide can animate
 * it. A part's share label is shown inside the bar only when the part is wide enough.
 */
import type { AnimArgs } from "./useSlideAnim";
import s from "./adjudicated.module.css";

export type Tone = "block" | "ask" | "allow" | "accent" | "grey" | "skip" | "soft";
export type Part = { key: string; n: number; tone: Tone; label: string; text: string };

const pct = (n: number, total: number) => (total ? Math.round((100 * n) / total) : 0);

export function StackBar({ parts, columns = parts.length, unit = "runs" }: { parts: Part[]; columns?: number; unit?: string }) {
  const total = parts.reduce((a, p) => a + p.n, 0);
  const shown = parts.filter((p) => p.n > 0);
  return (
    <div>
      <div className={s.stack} role="img" aria-label={shown.map((p) => `${p.label}: ${p.n} ${unit}`).join(", ")}>
        {shown.map((p) => (
          <div key={p.key} data-grow className={`${s.seg} ${s[`t_${p.tone}`]}`} style={{ width: `${(100 * p.n) / total}%` }}>
            {(100 * p.n) / total >= 7 ? `${pct(p.n, total)}%` : ""}
          </div>
        ))}
      </div>
      <div className={s.legend} style={{ gridTemplateColumns: `repeat(${Math.min(columns, shown.length)}, minmax(0, 1fr))` }}>
        {shown.map((p) => (
          <div key={p.key} className={s.legendItem} data-r>
            <span className={`${s.dot} ${s[`t_${p.tone}`]}`} />
            <div>
              <div className={s.legendNum}>
                {p.n.toLocaleString("en-US")}
                <small>{pct(p.n, total)}%</small>
              </div>
              <div className={s.legendText}>
                <b style={{ color: "var(--ink)", fontWeight: 600 }}>{p.label}.</b> {p.text}
              </div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

/** Animation step shared by the slides that use StackBar: parts grow from the left in order. */
export const growParts = ({ tl, q }: Pick<AnimArgs, "tl" | "q">) => {
  tl.from(q("[data-grow]"), { scaleX: 0, duration: 0.7, stagger: 0.12, ease: "power2.out" }, 0.55);
};
