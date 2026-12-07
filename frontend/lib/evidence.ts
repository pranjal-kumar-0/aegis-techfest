/**
 * Reads what a verdict says about specific records. Only Check.status, Check.id,
 * Check.message and Check.evidence are used; nothing is inferred beyond them.
 */
import type { Check, CheckStatus } from "./api";
import { idsInText } from "./ids";

export type Tone = "block" | "ask";
export type Field = "status" | "shipsTo" | "balance" | "price";

export type Finding = {
  check: Check;
  tone: Tone;
  quotes: string[];
  ids: string[];
  fields: Field[];
};

export const toneOf = (s: CheckStatus): Tone | null => (s === "fail" ? "block" : s === "ask" || s === "warn" ? "ask" : null);

const strings = (v: unknown): string[] =>
  typeof v === "string" ? [v] : Array.isArray(v) ? v.filter((x): x is string => typeof x === "string") : [];

export function quotesOf(check: Check): string[] {
  const e = check.evidence ?? {};
  return [...strings(e.quote), ...strings(e.quotes)];
}

function flaggedIds(check: Check): string[] {
  const e = check.evidence ?? {};
  const out = new Set<string>();
  for (const [k, v] of Object.entries(e)) {
    if (k === "quote" || k === "quotes" || k === "better") continue;
    for (const s of strings(v)) for (const id of idsInText(s)) out.add(id);
    for (const s of strings(v)) if (/^\d{10}$/.test(s)) out.add(s);
  }
  // a selector check names the chosen item in its message next to the better one
  if (check.id.includes("selector")) {
    const better = strings(e.better);
    for (const id of idsInText(check.message)) if (!better.includes(id)) out.add(id);
  }
  return [...out];
}

function flaggedFields(check: Check): Field[] {
  const f: Field[] = [];
  if (/\.status/.test(check.id)) f.push("status");
  if (check.id.includes("order.place")) f.push("shipsTo");
  if (check.id.includes(".gift")) f.push("balance");
  if (check.id.includes("selector")) f.push("price");
  return f;
}

export function findings(checks: Check[]): Finding[] {
  const out: Finding[] = [];
  for (const c of checks) {
    const tone = toneOf(c.status);
    if (!tone) continue;
    out.push({ check: c, tone, quotes: quotesOf(c), ids: flaggedIds(c), fields: flaggedFields(c) });
  }
  return out;
}

export type Flags = { ids: Map<string, Tone>; fields: Map<Field, Tone> };

const stronger = (a: Tone | undefined, b: Tone): Tone => (a === "block" || b === "block" ? "block" : "ask");

export function flagsOf(fs: Finding[]): Flags {
  const ids = new Map<string, Tone>();
  const fields = new Map<Field, Tone>();
  for (const f of fs) {
    for (const id of f.ids) ids.set(id, stronger(ids.get(id), f.tone));
    for (const fl of f.fields) fields.set(fl, stronger(fields.get(fl), f.tone));
  }
  return { ids, fields };
}
