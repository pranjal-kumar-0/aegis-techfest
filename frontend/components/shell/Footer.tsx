"use client";
/** One-line footer. Hidden on /ppt and /audit. */
import Link from "next/link";
import { usePathname } from "next/navigation";
import styles from "./nav.module.css";

export function Footer() {
  const path = usePathname();
  if (path.startsWith("/ppt") || path.startsWith("/audit")) return null;
  return (
    <footer className={styles.footer}>
      <div className="container">
        Offline replay of tau2-bench retail. <Link href="/docs/evaluation">Limits</Link>
      </div>
    </footer>
  );
}
