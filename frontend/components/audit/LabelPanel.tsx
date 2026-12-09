"use client";
import { useEffect, useState } from "react";
import { api, type AuditLabel, type LabelValue } from "@/lib/api";
import { LABELS, LABEL_HELP } from "@/lib/labels";
import { ErrorNote } from "@/components/common/ErrorNote";
import s from "./audit.module.css";

type Props = { unitId: string; labeller: string; existing?: AuditLabel; onSaved: () => void; onNext: () => void };

/** Keys 1 to 6 pick a label, ctrl or cmd + Enter saves, n jumps to the next open unit. */
export function LabelPanel({ unitId, labeller, existing, onSaved, onNext }: Props) {
  const [label, setLabel] = useState<LabelValue | null>(existing?.label ?? null);
  const [rationale, setRationale] = useState(existing?.rationale ?? "");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const [saved, setSaved] = useState(false);

  const canSave = Boolean(labeller && label && !busy);

  const save = async () => {
    if (!labeller || !label) return;
    setBusy(true);
    setError(null);
    try {
      await api.postLabel({ unitId, labeller, label, rationale });
      setSaved(true);
      onSaved();
    } catch (e) {
      setError(e);
    } finally {
      setBusy(false);
    }
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement | null;
      const typing = t && (t.tagName === "INPUT" || t.tagName === "TEXTAREA" || t.tagName === "SELECT");
      if ((e.ctrlKey || e.metaKey) && e.key === "Enter") {
        e.preventDefault();
        void save();
        return;
      }
      if (typing || e.ctrlKey || e.metaKey || e.altKey) return;
      const n = Number(e.key);
      if (n >= 1 && n <= LABELS.length) {
        setLabel(LABELS[n - 1] ?? null);
        setSaved(false);
      } else if (e.key === "n") onNext();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  return (
    <aside className={s.panel} aria-label="Label">
      <p className="eyebrow">Label</p>
      <div className={s.labels} role="radiogroup" aria-label="Label">
        {LABELS.map((l, i) => (
          <button
            key={l}
            type="button"
            role="radio"
            aria-checked={label === l}
            className={s.labelBtn}
            onClick={() => {
              setLabel(l);
              setSaved(false);
            }}
          >
            <kbd className={s.kbd}>{i + 1}</kbd>
            <span className={s.labelName}>{l}</span>
            <span className={s.labelHelp}>{LABEL_HELP[l]}</span>
          </button>
        ))}
      </div>
      <label htmlFor="rationale" className="eyebrow">
        Rationale
      </label>
      <textarea
        id="rationale"
        className={s.rationale}
        rows={5}
        value={rationale}
        maxLength={2000}
        placeholder="Cite the policy line or the user's words"
        onChange={(e) => {
          setRationale(e.target.value);
          setSaved(false);
        }}
      />
      <div className={s.saveRow}>
        <button type="button" className="btn btn-primary" disabled={!canSave} onClick={() => void save()}>
          {busy ? "Saving" : existing ? "Update label" : "Save label"}
        </button>
        <button type="button" className="btn" onClick={onNext}>
          Next open
        </button>
      </div>
      <p className={s.hint}>
        {!labeller ? "Enter your name above first." : saved ? "Saved. Gold is now revealed on the left." : "1 to 6 to pick, ctrl + Enter to save, n for next."}
      </p>
      {error ? <ErrorNote error={error} /> : null}
    </aside>
  );
}
