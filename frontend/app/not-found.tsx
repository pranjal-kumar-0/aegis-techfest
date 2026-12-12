import Link from "next/link";

export default function NotFound() {
  return (
    <div className="container" style={{ padding: "96px 0", display: "flex", flexDirection: "column", gap: 16 }}>
      <h1 className="h2">Page not found</h1>
      <p style={{ margin: 0, color: "var(--ink-2)" }}>This page does not exist.</p>
      <Link href="/" style={{ color: "var(--accent)", fontWeight: 600 }}>
        Back to the demo
      </Link>
    </div>
  );
}
