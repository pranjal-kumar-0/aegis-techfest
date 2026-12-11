import type { ReactNode } from "react";
import { DocsNav } from "@/components/docs/DocsNav";
import s from "@/components/docs/docs.module.css";
import { DOCS } from "@/lib/docs";

export default function DocsLayout({ children }: { children: ReactNode }) {
  return (
    <div className={`container ${s.layout}`}>
      <DocsNav items={DOCS.map((d) => ({ slug: d.slug, title: d.title }))} />
      <div>{children}</div>
    </div>
  );
}
