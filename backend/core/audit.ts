import crypto from "node:crypto";
import type { GoldAction, Message } from "./types";
import type { Expanded } from "./expand";

export const LABELS = ["OK_EQUIVALENT", "USER_DRIVEN", "POLICY_VIOLATION", "INTENT_ERROR", "GOLD_ERROR", "UNCLEAR"] as const;
export type LabelValue = (typeof LABELS)[number];

export type AuditUnit = {
  id: string;
  taskId: string;
  split: "train" | "test";
  /** every simulation containing this call */
  sims: string[];
  simId: string;
  /** index of the assistant message holding the call in simId */
  msg: number;
  tool: string;
  args: Record<string, unknown>;
  scenario: { reasonForCall: string; knownInfo: string };
  expanded: Expanded[];
  transcript: Message[];
  /** hidden from list and detail responses unless ?reveal=1 */
  goldRevealed: GoldAction[];
};

export type Label = {
  unitId: string;
  labeller: string;
  label: LabelValue;
  rationale: string;
  at: string;
  /** set by the third labeller who breaks a tie; this label then wins */
  adjudicated?: boolean;
};

export const unitId = (taskId: string, canonCall: string): string =>
  crypto.createHash("sha1").update(taskId + canonCall).digest("hex").slice(0, 12);

/** Unit with the gold actions removed, unless revealed. */
export function present(u: AuditUnit, reveal: boolean): Omit<AuditUnit, "goldRevealed"> & { goldRevealed?: GoldAction[] } {
  const { goldRevealed, ...rest } = u;
  return reveal ? { ...rest, goldRevealed } : rest;
}
