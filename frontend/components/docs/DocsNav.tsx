"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import s from "./docs.module.css";

export type DocsNavItem = { slug: string; title: string };

export function DocsNav({ items }: { items: DocsNavItem[] }) {
  const path = usePathname();
  return (
    <nav className={s.nav} aria-label="Docs">
      {items.map((d) => {
        const href = d.slug ? `/docs/${d.slug}` : "/docs";
        const on = path === href;
        return (
          <Link key={d.slug} href={href} className={on ? s.on : undefined} aria-current={on ? "page" : undefined}>
            {d.title}
          </Link>
        );
      })}
    </nav>
  );
}
