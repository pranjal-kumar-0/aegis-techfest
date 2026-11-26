import type { Label } from "./audit";

/**
 * Final label per unit. The latest adjudicated label wins. Otherwise the plurality of the
 * labellers' latest labels; a tie with no adjudication is left out (needs adjudication).
 */
export function resolvedLabels(lines: Label[]): Map<string, Label["label"]> {
  const latest = new Map<string, Map<string, Label>>();
  for (const l of lines) {
    const m = latest.get(l.unitId) ?? new Map<string, Label>();
    const prev = m.get(l.labeller);
    if (!prev || prev.at <= l.at) m.set(l.labeller, l);
    latest.set(l.unitId, m);
  }
  const out = new Map<string, Label["label"]>();
  for (const [unit, byLabeller] of latest) {
    const all = [...byLabeller.values()];
    const adj = all.filter((l) => l.adjudicated).sort((x, y) => y.at.localeCompare(x.at))[0];
    if (adj) {
      out.set(unit, adj.label);
      continue;
    }
    const counts = new Map<Label["label"], number>();
    for (const l of all) counts.set(l.label, (counts.get(l.label) ?? 0) + 1);
    const ranked = [...counts].sort((x, y) => y[1] - x[1]);
    if (ranked.length && (ranked.length === 1 || ranked[0]![1] > ranked[1]![1])) out.set(unit, ranked[0]![0]);
  }
  return out;
}
