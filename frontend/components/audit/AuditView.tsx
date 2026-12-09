"use client";
import { useEffect, useMemo, useState } from "react";
import { isNotFound } from "@/lib/api";
import { useLabeller } from "@/hooks/useLabeller";
import { useAgreement, useAuditUnit, useAuditUnits } from "@/hooks/useAudit";
import { EmptyState } from "@/components/common/EmptyState";
import { ErrorNote } from "@/components/common/ErrorNote";
import { LabellerBar } from "./LabellerBar";
import { AgreementStrip } from "./AgreementStrip";
import { UnitList } from "./UnitList";
import { UnitDetail } from "./UnitDetail";
import { LabelPanel } from "./LabelPanel";
import s from "./audit.module.css";

/**
 * Labelling tool for the unique non-gold calls. Labellers see the transcript up to the call,
 * the call with database-expanded attributes and the scenario. Aegis verdicts are never
 * requested here; benchmark gold is fetched only after this labeller has labelled the unit.
 */
export function AuditView() {
  const [labeller, setLabeller] = useLabeller();
  const [version, setVersion] = useState(0);
  const [selected, setSelected] = useState<string | null>(null);
  const [onlyOpen, setOnlyOpen] = useState(false);
  const units = useAuditUnits(labeller, version);
  const agreement = useAgreement(version);

  const list = useMemo(() => units.data ?? [], [units.data]);
  const mine = useMemo(() => new Map(list.flatMap((u) => (u.labels?.[0] ? [[u.id, u.labels[0]] as const] : []))), [list]);
  const shown = useMemo(() => (onlyOpen ? list.filter((u) => !mine.has(u.id)) : list), [list, onlyOpen, mine]);

  useEffect(() => {
    if (!selected && shown[0]) setSelected(shown[0].id);
  }, [selected, shown]);

  const myLabel = selected ? mine.get(selected) : undefined;
  const detail = useAuditUnit(selected, Boolean(myLabel));

  const nextOpen = () => {
    const at = list.findIndex((u) => u.id === selected);
    const after = [...list.slice(at + 1), ...list.slice(0, at + 1)].find((u) => !mine.has(u.id) && u.id !== selected);
    if (after) setSelected(after.id);
  };

  const empty = (
    <EmptyState title="No audit units yet" command="cd backend && npx tsx scripts/audit-sample.ts">
      The backend has not built the audit units. Once it has, the unique non-gold calls appear here for labelling.
    </EmptyState>
  );
  if (units.error) return isNotFound(units.error) ? empty : <ErrorNote error={units.error} />;
  if (!units.loading && units.data && units.data.length === 0) return empty;

  return (
    <div className={s.audit}>
      <div className={s.top}>
        <LabellerBar name={labeller} onSave={setLabeller} done={mine.size} total={list.length} />
        <AgreementStrip data={agreement.data} />
      </div>
      <div className={s.body}>
        <UnitList units={shown} mine={mine} selected={selected} onSelect={setSelected} onlyOpen={onlyOpen} onToggleOpen={setOnlyOpen} loading={units.loading} />
        <div className={s.detail}>
          {detail.error ? (
            <ErrorNote error={detail.error} />
          ) : detail.data && detail.data.id === selected ? (
            <UnitDetail unit={detail.data} />
          ) : (
            <p className="muted">{selected ? "Loading unit" : "Select a unit"}</p>
          )}
        </div>
        {selected ? (
          <LabelPanel
            key={selected}
            unitId={selected}
            labeller={labeller}
            existing={myLabel}
            onSaved={() => setVersion((v) => v + 1)}
            onNext={nextOpen}
          />
        ) : (
          <div />
        )}
      </div>
    </div>
  );
}
