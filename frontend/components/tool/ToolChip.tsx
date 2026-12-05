import { toolKind, type ToolKind } from "@/lib/toolKind";
import s from "./tool.module.css";

export type ToolChipProps = { name: string; kind?: ToolKind; size?: "sm" | "md" };

function Icon({ kind }: { kind: ToolKind }) {
  return kind === "write" ? (
    <svg width="12" height="12" viewBox="0 0 12 12" aria-hidden="true">
      <path d="M2 10l.6-2.4L8.2 2a1 1 0 0 1 1.4 0l.4.4a1 1 0 0 1 0 1.4L4.4 9.4 2 10Z" fill="none" stroke="currentColor" strokeWidth="1.3" strokeLinejoin="round" />
    </svg>
  ) : (
    <svg width="12" height="12" viewBox="0 0 12 12" aria-hidden="true">
      <path d="M1 6s1.8-3.2 5-3.2S11 6 11 6s-1.8 3.2-5 3.2S1 6 1 6Z" fill="none" stroke="currentColor" strokeWidth="1.3" strokeLinejoin="round" />
      <circle cx="6" cy="6" r="1.4" fill="currentColor" />
    </svg>
  );
}

/** Icon plus mono tool name. Pencil for write tools, eye for read tools. */
export function ToolChip({ name, kind, size = "md" }: ToolChipProps) {
  const k = kind ?? toolKind(name);
  return (
    <span className={`${s.chip} ${k === "write" ? s.chipWrite : s.chipRead} ${size === "sm" ? s.chipSm : ""}`}>
      <Icon kind={k} />
      <span className={s.chipName}>{name}</span>
    </span>
  );
}
