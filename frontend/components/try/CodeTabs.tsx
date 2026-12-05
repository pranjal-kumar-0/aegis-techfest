"use client";
import { useState } from "react";
import { CodeBlock } from "@/components/docs/CodeBlock";
import type { CheckRequest } from "@/lib/v1";
import { curlFor, pythonFor, tsFor } from "@/lib/snippets";
import s from "./try.module.css";

const TABS = [
  { id: "curl", label: "curl", lang: "bash", make: curlFor },
  { id: "ts", label: "TypeScript", lang: "ts", make: tsFor },
  { id: "py", label: "Python", lang: "python", make: pythonFor },
] as const;

/** The exact request as curl, TypeScript or Python. */
export function CodeTabs({ request }: { request: CheckRequest }) {
  const [tab, setTab] = useState<(typeof TABS)[number]["id"]>("curl");
  const cur = TABS.find((t) => t.id === tab) ?? TABS[0];
  return (
    <section className={s.codeTabs} aria-label="Code for this request">
      <div className={s.tabs} role="tablist">
        {TABS.map((t) => (
          <button key={t.id} type="button" role="tab" aria-selected={t.id === tab} className={`${s.tab} ${t.id === tab ? s.tabOn : ""}`} onClick={() => setTab(t.id)}>
            {t.label}
          </button>
        ))}
      </div>
      <CodeBlock code={cur.make(request)} lang={cur.lang} />
    </section>
  );
}
