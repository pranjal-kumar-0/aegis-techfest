"use client";
import { useMemo } from "react";
import type { Message, SimDetail, SimStep, Verdict } from "@/lib/api";
import { caseByKey, type CaseKey, type DemoCase } from "@/lib/cases";
import { useCaseVerdict } from "@/components/demo/useCaseVerdict";
import { useSim } from "@/hooks/useSim";

export type SlideCase = {
  c: DemoCase;
  sim: SimDetail | null;
  step: SimStep | null;
  /** arguments that were checked: recorded args plus the case's own edit */
  args: Record<string, unknown>;
  verdict: Verdict | null;
  /** transcript up to and including the call */
  messages: Message[];
  loading: boolean;
  error: unknown;
};

/**
 * Loads one demo case for a slide: the real conversation (GET /api/sims/:id, cached) and its
 * verdict. An unedited call uses the verdict the conversation returns; an edited call is sent
 * to POST /api/verify with profile "strict".
 */
export function useSlideCase(key: CaseKey): SlideCase {
  const c = caseByKey(key);
  const simState = useSim(c.simId);
  const sim = simState.data;
  const cv = useCaseVerdict(sim, c, null);
  const messages = useMemo(() => (sim ? sim.messages.slice(0, c.msg + 1) : []), [sim, c.msg]);
  const missing = sim && !cv.step ? new Error("The recorded call is missing from this conversation.") : null;
  const error = simState.error ?? cv.error ?? missing;
  const loading = !error && !(sim && cv.step && cv.verdict);
  return { c, sim, step: cv.step, args: cv.args, verdict: cv.verdict, messages, loading, error };
}
