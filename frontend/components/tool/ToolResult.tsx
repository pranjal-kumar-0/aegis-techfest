"use client";
import { useState } from "react";
import { linkCall } from "./link";
import s from "./tool.module.css";

export type ToolResultProps = { name: string; callId: string; content: string; error: boolean; variant?: "inline" | "card" };

function pretty(content: string): string {
  try {
    return JSON.stringify(JSON.parse(content), null, 2);
  } catch {
    return content;
  }
}

function summary(content: string): string {
  try {
    const v: unknown = JSON.parse(content);
    if (v && typeof v === "object" && !Array.isArray(v)) {
      const o = v as Record<string, unknown>;
      if (typeof o.order_id === "string") return `order ${o.order_id}`;
      if (typeof o.user_id === "string") return `user ${o.user_id}`;
      if (typeof o.product_id === "string") return `product ${o.product_id}`;
    }
  } catch {
    /* plain text result */
  }
  const one = content.replace(/\s+/g, " ").trim();
  return one.length > 60 ? `${one.slice(0, 60)}...` : one;
}

const CAP = 1600;

/** What a tool sent back. No frame and no badge, so it never reads as a call. */
export function ToolResult({ name, callId, content, error, variant = "inline" }: ToolResultProps) {
  const [open, setOpen] = useState(false);
  const body = pretty(content);
  return (
    <div
      className={`${s.result} ${error ? s.resultErr : ""} ${variant === "card" ? s.resultCard : ""}`}
      data-call-id={callId}
      onMouseEnter={() => linkCall(callId, true)}
      onMouseLeave={() => linkCall(callId, false)}
    >
      <button type="button" className={s.resultBtn} aria-expanded={open} aria-label={`Result of ${name}`} onClick={() => setOpen((o) => !o)}>
        <svg className={s.ret} width="14" height="14" viewBox="0 0 14 14" aria-hidden="true">
          <path d="M12 3v4a2 2 0 0 1-2 2H3m0 0 2.6-2.6M3 9l2.6 2.6" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
        <span className={s.resultText}>{error ? `refused: ${summary(content)}` : `returned ${summary(content)}`}</span>
      </button>
      {open ? <pre className={s.resultBody}>{body.length > CAP ? `${body.slice(0, CAP)}...` : body}</pre> : null}
    </div>
  );
}
