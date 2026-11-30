/**
 * SVG bar for an estimate on 0 to 1 with a 95% interval whisker. Props: est, lo, hi (fractions),
 * color? (CSS colour, default accent), width? (default 320), height? (default 20). The bar has
 * data-bar="x" and the whisker data-whisker so callers can animate them with GSAP.
 */
import s from "./ui.module.css";

export type IntervalBarProps = { est: number; lo: number; hi: number; color?: string; width?: number; height?: number };

export function IntervalBar({ est, lo, hi, color = "var(--accent)", width = 320, height = 20 }: IntervalBarProps) {
  const mid = height / 2;
  const cap = height * 0.3;
  const xl = lo * width;
  const xh = hi * width;
  const d = `M${xl} ${mid}H${xh}M${xl} ${mid - cap}V${mid + cap}M${xh} ${mid - cap}V${mid + cap}`;
  return (
    <svg className={s.ibar} width={width} height={height} viewBox={`0 0 ${width} ${height}`} role="img" aria-label={`${(est * 100).toFixed(1)}%, interval ${(lo * 100).toFixed(1)} to ${(hi * 100).toFixed(1)}%`}>
      <rect x={0.5} y={0.5} width={width - 1} height={height - 1} rx={6} fill="var(--well)" stroke="var(--line)" />
      <rect data-bar="x" x={0} y={0} width={Math.max(est * width, 0)} height={height} rx={6} fill={color} />
      <path data-whisker d={d} fill="none" stroke="#fff" strokeWidth={4} strokeLinecap="round" />
      <path data-whisker d={d} fill="none" stroke="var(--ink)" strokeWidth={1.5} strokeLinecap="round" />
    </svg>
  );
}
