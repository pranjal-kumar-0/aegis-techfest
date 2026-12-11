import Link from "next/link";
import type { ReactNode } from "react";
import { parseMarkdown, type Block, type Inline } from "@/lib/md";
import { CodeBlock } from "./CodeBlock";
import s from "./docs.module.css";

function inline(xs: Inline[]): ReactNode {
  return xs.map((x, i) => {
    if (x.t === "code") return <code key={i}>{x.v}</code>;
    if (x.t === "bold") return <strong key={i}>{x.v}</strong>;
    if (x.t === "link") return x.href.startsWith("/") ? <Link key={i} href={x.href}>{x.v}</Link> : <a key={i} href={x.href}>{x.v}</a>;
    return x.v;
  });
}

function block(b: Block, i: number): ReactNode {
  switch (b.t) {
    case "heading": {
      const Tag = `h${b.level}` as "h1" | "h2" | "h3";
      return <Tag key={i} id={b.id}>{inline(b.inline)}</Tag>;
    }
    case "p":
      return <p key={i}>{inline(b.inline)}</p>;
    case "quote":
      return <blockquote key={i}>{inline(b.inline)}</blockquote>;
    case "code":
      return <CodeBlock key={i} code={b.text} lang={b.lang} />;
    case "list": {
      const items = b.items.map((it, j) => <li key={j}>{inline(it)}</li>);
      return b.ordered ? <ol key={i}>{items}</ol> : <ul key={i}>{items}</ul>;
    }
    case "table":
      return (
        <div key={i} className={s.tableWrap}>
          <table>
            <thead>
              <tr>{b.head.map((c, j) => <th key={j}>{inline(c)}</th>)}</tr>
            </thead>
            <tbody>
              {b.rows.map((r, j) => (
                <tr key={j}>{r.map((c, k) => <td key={k}>{inline(c)}</td>)}</tr>
              ))}
            </tbody>
          </table>
        </div>
      );
  }
}

/** Renders a markdown string from the docs subset. */
export function Markdown({ source }: { source: string }) {
  return <article className={s.prose}>{parseMarkdown(source).map(block)}</article>;
}
