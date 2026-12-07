/**
 * Table of every rule and how often it fired, sorted by total fires. Props: rules
 * (results.real[split].rules). "Fired on matching" counts calls that match the benchmark,
 * "fired on differing" counts calls that differ from it.
 */
import type { RuleRow } from "@/lib/api";
import { MonoTag } from "@/components/ui";
import s from "./results.module.css";

const SEV: Record<RuleRow["severity"], "block" | "ask" | "neutral"> = { BLOCK: "block", ASK: "ask", WARN: "neutral" };

export function RuleTable({ rules }: { rules: RuleRow[] }) {
  const sorted = [...rules].sort((a, b) => b.firesOnGold + b.firesOnNonGold - (a.firesOnGold + a.firesOnNonGold));
  return (
    <div className={s.tableWrap}>
      <table className={s.table}>
        <thead>
          <tr>
            <th>Tier</th>
            <th>Rule</th>
            <th>Severity</th>
            <th className={s.num}>Fired on matching calls</th>
            <th className={s.num}>Fired on differing calls</th>
          </tr>
        </thead>
        <tbody>
          {sorted.map((r) => (
            <tr key={r.id}>
              <td>
                <MonoTag tone="accent">T{r.tier}</MonoTag>
              </td>
              <td>
                <div className={s.ruleLabel}>{r.label}</div>
                <div className={s.ruleId}>{r.id}</div>
              </td>
              <td>
                <MonoTag tone={SEV[r.severity]}>{r.severity}</MonoTag>
              </td>
              <td className={s.num}>{r.firesOnGold.toLocaleString("en-US")}</td>
              <td className={s.num}>{r.firesOnNonGold.toLocaleString("en-US")}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
