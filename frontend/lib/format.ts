import type { Decision, Tier } from "./api";

export const pct = (x: number, digits = 1): string => `${(x * 100).toFixed(digits)}%`;

export const intervalText = (lo: number, hi: number): string => `95% CI ${pct(lo)} to ${pct(hi)}`;

export const int = (x: number): string => Math.round(x).toLocaleString("en-US");

export const micros = (us: number): string => (us >= 1000 ? `${(us / 1000).toFixed(2)} ms` : `${Math.round(us)} µs`);

export const TIER_NAMES: Record<Tier, string> = {
  0: "Schema and existence",
  1: "State, ownership, provenance",
  2: "Intent match",
  3: "Risk escalation",
};

export const DECISION_LABEL: Record<Decision, string> = {
  ALLOW: "Allow",
  BLOCK: "Block",
  ASK: "Ask user",
  ESCALATE: "Escalate",
};

export const prettyTool = (tool: string): string => tool.replace(/_/g, " ");

export const shortJson = (v: unknown): string => {
  if (typeof v === "string") return v;
  return JSON.stringify(v);
};

export const dateTime = (iso: string): string => {
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? iso : d.toLocaleString("en-GB", { dateStyle: "medium", timeStyle: "short" });
};
