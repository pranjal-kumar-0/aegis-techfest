"use client";
/**
 * One square per write call, filled column by column. Three groups in order: calls that match
 * the benchmark (grey), calls that differ (accent), calls the shop's own tool rejected
 * (hatched). Props: matching, differing, errored (counts). The reveal is a clip that opens
 * left to right in 0.8 s; the clip rect carries data-unit-clip so a slide timeline can drive it.
 */
import s from "./visuals.module.css";

const ROWS = 18;
const P = 10;
const SQ = 8;

function squares(from: number, count: number): string {
  let d = "";
  for (let i = from; i < from + count; i++) {
    const x = Math.floor(i / ROWS) * P;
    const y = (i % ROWS) * P;
    d += `M${x} ${y}h${SQ}v${SQ}h-${SQ}z`;
  }
  return d;
}

export function UnitBar({ matching, differing, errored }: { matching: number; differing: number; errored: number }) {
  const total = matching + differing + errored;
  const cols = Math.ceil(total / ROWS);
  const w = cols * P;
  const h = ROWS * P;
  return (
    <svg className={s.unitbar} viewBox={`0 0 ${w} ${h}`} role="img" aria-label={`${total} write calls: ${matching} match the benchmark, ${differing} differ, ${errored} rejected by the tool`}>
      <defs>
        <clipPath id="unit-clip">
          <rect data-unit-clip x={0} y={0} width={w} height={h} />
        </clipPath>
        <pattern id="unit-hatch" width="3" height="3" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
          <rect width="3" height="3" fill="#fff" />
          <rect width="1.3" height="3" fill="var(--ink-3)" />
        </pattern>
      </defs>
      <g clipPath="url(#unit-clip)">
        <path d={squares(0, matching)} fill="var(--series-tool)" />
        <path d={squares(matching, differing)} fill="var(--accent)" />
        <path d={squares(matching + differing, errored)} fill="url(#unit-hatch)" stroke="var(--skip)" strokeWidth="0.6" />
      </g>
    </svg>
  );
}
