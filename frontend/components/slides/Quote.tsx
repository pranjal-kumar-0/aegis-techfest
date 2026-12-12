import type { ReactNode } from "react";
import s from "./visuals.module.css";

/** Small mono label above a slide card section. */
export function Label({ children }: { children: ReactNode }) {
  return <div className={s.label}>{children}</div>;
}

/**
 * Customer speech bubble with the quoted words highlighted. Props: text (whole words),
 * mark? (substring of text to highlight, default all of it).
 */
export function Quote({ text, mark }: { text: string; mark?: string }) {
  const at = mark ? text.toLowerCase().indexOf(mark.toLowerCase()) : -1;
  const body =
    mark && at >= 0 ? (
      <>
        {text.slice(0, at)}
        <mark className={s.mark}>{text.slice(at, at + mark.length)}</mark>
        {text.slice(at + mark.length)}
      </>
    ) : (
      <mark className={s.mark}>{text}</mark>
    );
  return (
    <div className={s.bubble}>
      <span aria-hidden="true">...</span> {body} <span aria-hidden="true">...</span>
    </div>
  );
}
