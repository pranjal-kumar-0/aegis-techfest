"use client";
/**
 * Top navigation: logo mark and the Demo, Try it, Architecture, Results, Benchmarks, Policy and Docs links. No props. Hidden on /ppt and /audit.
 */
import Link from "next/link";
import { usePathname } from "next/navigation";
import styles from "./nav.module.css";

const LINKS = [
  { href: "/", label: "Demo" },
  { href: "/try", label: "Try it" },
  { href: "/architecture", label: "Architecture" },
  { href: "/results", label: "Results" },
  { href: "/benchmarks", label: "Benchmarks" },
  { href: "/policy", label: "Policy" },
  { href: "/docs", label: "Docs" },
] as const;

function Logo() {
  return (
    <svg width="32" height="32" viewBox="0 0 32 32" aria-hidden="true">
      <rect width="32" height="32" rx="9" fill="#0b0d12" />
      <path d="M16 6.5 24 9.6v6.2c0 4.7-3.2 7.8-8 9.7-4.8-1.9-8-5-8-9.7V9.6L16 6.5Z" fill="#fff" />
      <path d="m12.6 16 2.4 2.4 4.4-4.8" fill="none" stroke="#0b0d12" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

export function Nav() {
  const path = usePathname();
  if (path.startsWith("/ppt") || path.startsWith("/audit")) return null;
  const active = (href: string) => (href === "/" ? path === "/" : path.startsWith(href));
  return (
    <header className={styles.nav}>
      <div className={`container ${styles.inner}`}>
        <Link href="/" className={styles.brand}>
          <Logo />
          <span>Aegis</span>
        </Link>
        <nav className={styles.links} aria-label="Primary">
          {LINKS.map((l) => (
            <Link key={l.href} href={l.href} className={active(l.href) ? styles.active : undefined} aria-current={active(l.href) ? "page" : undefined}>
              {l.label}
            </Link>
          ))}
        </nav>
      </div>
    </header>
  );
}
