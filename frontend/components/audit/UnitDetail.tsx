import type { AuditDetail } from "@/lib/api";
import { useMemo } from "react";
import { ToolCall } from "@/components/tool/ToolCall";
import { idLabelsFromBook, sessionUserOf } from "@/lib/idLabels";
import { recordBook } from "@/lib/records";
import { MessageRow } from "@/components/replay/MessageRow";
import { ExpandedRecords } from "./ExpandedRecords";
import s from "./audit.module.css";

/** What a labeller sees: scenario, transcript up to the call, the call and its expanded records. */
export function UnitDetail({ unit }: { unit: AuditDetail }) {
  const labels = useMemo(() => idLabelsFromBook(recordBook(unit.transcript, unit.transcript.length), sessionUserOf(unit.transcript)), [unit.transcript]);
  const names = useMemo(() => {
    const m = new Map<string, string>();
    for (const x of unit.transcript) if (x.role === "assistant") for (const c of x.calls) m.set(c.id, c.name);
    return m;
  }, [unit.transcript]);
  return (
    <div className={s.unitDetail}>
      <section className={s.block}>
        <h3 className={s.h}>Scenario given to the simulated user</h3>
        <p className={s.scenario}>{unit.scenario.reasonForCall}</p>
        <p className={`${s.scenario} muted`}>{unit.scenario.knownInfo}</p>
      </section>
      <section className={s.block}>
        <h3 className={s.h}>
          Transcript up to the call <span className="muted">· {unit.simId}</span>
        </h3>
        <ol className={s.transcript}>
          {unit.transcript.map((m, i) => (
            <MessageRow key={i} index={i} message={m} pending={false} active={false} typing={false} speed={1} callName={m.role === "tool" ? names.get(m.callId) : undefined} labels={labels} />
          ))}
        </ol>
      </section>
      <section className={s.block}>
        <h3 className={s.h}>The call</h3>
        <ToolCall variant="card" name={unit.tool} args={unit.args} labels={labels} />
      </section>
      <section className={s.block}>
        <h3 className={s.h}>Database attributes at that moment</h3>
        <ExpandedRecords records={unit.expanded} />
      </section>
      {unit.goldRevealed ? (
        <section className={s.block}>
          <h3 className={s.h}>Benchmark gold, revealed after your label</h3>
          {unit.goldRevealed.length ? (
            unit.goldRevealed.map((g, i) => (
              <pre key={i} className={s.gold}>
                {g.name}({JSON.stringify(g.args, null, 2)})
              </pre>
            ))
          ) : (
            <p className="muted">The gold for this task has no actions.</p>
          )}
        </section>
      ) : null}
    </div>
  );
}
