"use client";
import { useEffect, useState } from "react";
import s from "./audit.module.css";

export function LabellerBar({ name, onSave, done, total }: { name: string; onSave: (n: string) => void; done: number; total: number }) {
  const [draft, setDraft] = useState(name);
  useEffect(() => setDraft(name), [name]);
  return (
    <form
      className={s.labeller}
      onSubmit={(e) => {
        e.preventDefault();
        onSave(draft);
      }}
    >
      <label htmlFor="labeller" className="eyebrow">
        Labeller
      </label>
      <input id="labeller" className="field" value={draft} maxLength={40} placeholder="your name" onChange={(e) => setDraft(e.target.value)} />
      <button type="submit" className="btn btn-sm" disabled={draft.trim() === name}>
        Save
      </button>
      {name ? (
        <span className="muted">
          {done} of {total} labelled by {name}
        </span>
      ) : (
        <span className={s.warn}>Enter your name to label</span>
      )}
    </form>
  );
}
