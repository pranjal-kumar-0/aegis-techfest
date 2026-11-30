/** Mono uppercase blue label. Props: children, size? ("default" | "slide", slide is 22px), className?. Use " · " between parts. */
import type { ReactNode } from "react";
import s from "./ui.module.css";

export function Eyebrow({ children, size = "default", className }: { children: ReactNode; size?: "default" | "slide"; className?: string }) {
  const cls = [s.eyebrow, size === "slide" ? s.eyebrowSlide : "", className ?? ""].filter(Boolean).join(" ");
  return <div className={cls}>{children}</div>;
}
