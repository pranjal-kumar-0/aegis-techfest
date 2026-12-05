"use client";
import { useEffect } from "react";
import type { CaseKey } from "@/lib/cases";

export type UrlState = { case: CaseKey | null; edit: number | null };

/** Reads `?case=E&edit=2` (edit is the 1 based Break it preset). */
export function readUrl(): UrlState {
  const q = new URLSearchParams(window.location.search);
  const c = q.get("case");
  const e = Number(q.get("edit"));
  return { case: c && /^[A-F]$/.test(c) ? (c as CaseKey) : null, edit: Number.isInteger(e) && e > 0 ? e : null };
}

/** Mirrors the case and preset into the address bar with the History API, no reload. */
export function useUrlWriter(ready: boolean, caseKey: CaseKey, edit: number | null) {
  useEffect(() => {
    if (!ready) return;
    const q = new URLSearchParams({ case: caseKey });
    if (edit) q.set("edit", String(edit));
    window.history.replaceState(null, "", `${window.location.pathname}?${q.toString()}`);
  }, [ready, caseKey, edit]);
}
