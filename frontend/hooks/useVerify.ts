"use client";
import { useCallback, useRef, useState } from "react";
import { api, type Profile, type Verdict } from "@/lib/api";

export type VerifyRun = { id: number; original: Verdict; edited: Verdict; args: Record<string, unknown>; profile: Profile };

type Input = { simId: string; msg: number; tool: string; original: Record<string, unknown>; edited: Record<string, unknown>; profile: Profile };

/** Runs the real verifier on the recorded call and on the edited call, under the same profile. */
export function useVerify() {
  const [run, setRun] = useState<VerifyRun | null>(null);
  const [error, setError] = useState<unknown>(null);
  const [busy, setBusy] = useState(false);
  const seq = useRef(0);

  const verify = useCallback(async (i: Input) => {
    const id = ++seq.current;
    setBusy(true);
    setError(null);
    try {
      const base = { simId: i.simId, msg: i.msg, tool: i.tool, profile: i.profile };
      const [original, edited] = await Promise.all([api.verify({ ...base, args: i.original }), api.verify({ ...base, args: i.edited })]);
      if (id === seq.current) setRun({ id, original, edited, args: i.edited, profile: i.profile });
    } catch (e) {
      if (id === seq.current) setError(e);
    } finally {
      if (id === seq.current) setBusy(false);
    }
  }, []);

  const clear = useCallback(() => {
    seq.current++;
    setRun(null);
    setError(null);
    setBusy(false);
  }, []);

  return { run, error, busy, verify, clear };
}
