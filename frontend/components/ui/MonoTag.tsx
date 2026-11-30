/**
 * Inline mono pill. Props: tone ("neutral" default, "accent", "allow", "ask", "block", "dark"),
 * dot? (leading 6px dot), size? ("default" | "slide", slide is 18px type for the 1920 stage), className?, children.
 */
import type { ReactNode } from "react";
import s from "./ui.module.css";

export type Tone = "neutral" | "accent" | "allow" | "ask" | "block" | "dark";

export function MonoTag({ tone = "neutral", dot, size = "default", className, children }: { tone?: Tone; dot?: boolean; size?: "default" | "slide"; className?: string; children: ReactNode }) {
  const cls = [s.tag, s[`tag_${tone}`], size === "slide" ? s.tagSlide : "", className ?? ""].filter(Boolean).join(" ");
  return (
    <span className={cls}>
      {dot ? <i className={s.tagDot} aria-hidden="true" /> : null}
      {children}
    </span>
  );
}
