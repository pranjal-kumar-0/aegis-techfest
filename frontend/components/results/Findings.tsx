/**
 * Four findings tiles about the benchmark itself. Props: findings (results.findings).
 * Every number comes from the data.
 */
import type { ResultsFile } from "@/lib/api";
import { StatTile } from "@/components/ui";
import s from "./results.module.css";

export function Findings({ findings }: { findings: ResultsFile["findings"] }) {
  const drift = findings.goldDriftTasks;
  return (
    <div className={s.findings}>
      <StatTile label="Exchanges of an item for itself that the tool accepted" value={findings.identityExchanges} caption="the shop's own tool allows these" />
      <StatTile label="Address or payment changes after an item change" value={findings.policyOrderCalls} caption="the policy forbids this order of steps" />
      <StatTile label="Tasks whose expected answer changed upstream" value={drift.length} caption={drift.length ? `tasks ${drift.join(", ")}` : "none"} />
      <StatTile
        label="State replay mismatches"
        value={findings.stateReplay.mismatches}
        caption={`over ${findings.stateReplay.reads.toLocaleString("en-US")} recorded reads`}
        tone={findings.stateReplay.mismatches === 0 ? "allow" : "block"}
      />
    </div>
  );
}
