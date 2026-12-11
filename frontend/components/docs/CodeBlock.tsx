"use client";
import { useEffect, useRef, useState } from "react";
import s from "./docs.module.css";

/** Fenced code with a copy button. The button reads "Copied" for 1.5 s. */
export function CodeBlock({ code, lang }: { code: string; lang?: string }) {
  const [copied, setCopied] = useState(false);
  const timer = useRef<number | undefined>(undefined);
  useEffect(() => () => window.clearTimeout(timer.current), []);
  const copy = () => {
    void navigator.clipboard.writeText(code).then(() => {
      setCopied(true);
      window.clearTimeout(timer.current);
      timer.current = window.setTimeout(() => setCopied(false), 1500);
    });
  };
  return (
    <div className={s.code}>
      <button type="button" className={s.copy} onClick={copy} aria-label={copied ? "Copied" : "Copy code"}>
        {copied ? "Copied" : "Copy"}
      </button>
      <pre data-lang={lang}>
        <code>{code}</code>
      </pre>
    </div>
  );
}
