import type { ReactNode } from "react";
import s from "./common.module.css";

export function EmptyState({ title, children, command }: { title: string; children?: ReactNode; command?: string }) {
  return (
    <div className={s.empty} role="status">
      <p className={s.emptyTitle}>{title}</p>
      {children ? <div className={s.emptyBody}>{children}</div> : null}
      {command ? <code className={s.cmd}>{command}</code> : null}
    </div>
  );
}
