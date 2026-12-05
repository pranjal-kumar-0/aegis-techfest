"use client";
/**
 * "Break it" card. Props: presets (from lib/cases), activeId (preset currently applied, or
 * null), ran (decision the API returned for each preset already run, never stored data),
 * busy (a verify request is in flight), onRun(preset), onReset().
 */
import type { Decision } from "@/lib/api";
import type { Preset } from "@/lib/cases";
import { Card, DecisionBadge } from "@/components/ui";
import s from "./BreakIt.module.css";

export type BreakItProps = {
  presets: Preset[];
  activeId: string | null;
  ran: Record<string, Decision>;
  busy: boolean;
  onRun: (p: Preset) => void;
  onReset: () => void;
};

export function BreakIt({ presets, activeId, ran, busy, onRun, onReset }: BreakItProps) {
  return (
    <Card eyebrow="Break it" title="Change the call, see the verdict" pad={20}>
      <ul className={s.list}>
        {presets.map((p) => {
          const d = ran[p.id];
          return (
            <li key={p.id}>
              <button type="button" className={`${s.btn} ${activeId === p.id ? s.on : ""}`} onClick={() => onRun(p)} disabled={busy && activeId === p.id} aria-pressed={activeId === p.id}>
                <span className={s.top}>
                  <span className={s.label}>{p.label}</span>
                  {d ? <DecisionBadge decision={d} sub={false} /> : null}
                </span>
              </button>
            </li>
          );
        })}
      </ul>
      <button type="button" className={s.reset} onClick={onReset} disabled={!activeId}>
        Reset to recorded call
      </button>
    </Card>
  );
}
