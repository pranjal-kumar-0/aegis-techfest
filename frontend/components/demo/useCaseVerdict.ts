"use client";
import { useEffect, useMemo, useState } from "react";
import { api, type SimDetail, type SimStep, type Verdict } from "@/lib/api";
import type { DemoCase, Preset } from "@/lib/cases";

type Result = { key: string; verdict: Verdict | null; error: unknown };

export type CaseVerdict = {
  step: SimStep | null;
  /** arguments actually checked: recorded args, case edit, then the active Break it preset */
  args: Record<string, unknown>;
  /** the checked call differs from the recorded one */
  edited: boolean;
  verdict: Verdict | null;
  error: unknown;
};

/**
 * Verdict for the current case. An unedited call uses the verdict that GET /api/sims/:id
 * returned for it; an edited call (the case's own edit or a Break it preset) is sent to
 * POST /api/verify with profile "strict". Results are matched to their request, so a slow
 * response for an earlier call is never shown.
 */
export function useCaseVerdict(sim: SimDetail | null, c: DemoCase, preset: Preset | null): CaseVerdict {
  const step = useMemo(() => sim?.steps.find((s) => s.msg === c.msg) ?? null, [sim, c.msg]);
  const args = useMemo(() => ({ ...(step?.args ?? {}), ...(c.edit ?? {}), ...(preset?.edit ?? {}) }), [step, c.edit, preset]);
  const edited = Boolean(step) && JSON.stringify(args) !== JSON.stringify(step?.args);
  const key = `${c.simId}|${c.msg}|${JSON.stringify(args)}`;
  const [res, setRes] = useState<Result | null>(null);

  useEffect(() => {
    if (!step || !edited) return;
    let live = true;
    api.verify({ simId: c.simId, msg: c.msg, tool: step.tool, args, profile: "strict" }).then(
      (verdict) => live && setRes({ key, verdict, error: null }),
      (error: unknown) => live && setRes({ key, verdict: null, error }),
    );
    return () => {
      live = false;
    };
    // key identifies the request
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, step, edited]);

  if (!step) return { step: null, args, edited: false, verdict: null, error: null };
  if (!edited) return { step, args, edited, verdict: step.verdict, error: null };
  const mine = res?.key === key ? res : null;
  return { step, args, edited, verdict: mine?.verdict ?? null, error: mine?.error ?? null };
}
