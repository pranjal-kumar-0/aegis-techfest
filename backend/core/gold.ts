import type { GoldAction, GoldTask, ToolCall } from "./types";

const sortPairs = (olds: string[], news: string[]) =>
  olds.map((o, i) => `${o}>${news[i] ?? ""}`).sort();

/** Canonical form of a write call, ignoring the order of item lists. */
export function canon(name: string, args: Record<string, unknown>): string {
  const a = { ...args } as Record<string, any>;
  if (Array.isArray(a.item_ids) && Array.isArray(a.new_item_ids)) {
    a.pairs = sortPairs(a.item_ids, a.new_item_ids);
    delete a.item_ids;
    delete a.new_item_ids;
  } else if (Array.isArray(a.item_ids)) {
    a.item_ids = [...a.item_ids].sort();
  }
  const keys = Object.keys(a).sort();
  return name + JSON.stringify(keys.map((k) => [k, a[k]]));
}

export const matchesGold = (call: Pick<ToolCall, "name" | "args">, task: GoldTask | undefined): boolean =>
  !!task && task.actions.some((g: GoldAction) => g.name === call.name && canon(g.name, g.args) === canon(call.name, call.args));
