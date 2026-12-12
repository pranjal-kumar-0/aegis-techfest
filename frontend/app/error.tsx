"use client";

export default function ErrorPage({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <div className="container" style={{ padding: "96px 0", display: "flex", flexDirection: "column", gap: 16, alignItems: "flex-start" }}>
      <h1 className="h2">Something went wrong</h1>
      <p style={{ margin: 0, color: "var(--ink-2)" }}>The page failed to load.</p>
      <button type="button" onClick={reset} style={{ padding: "10px 18px", borderRadius: "var(--r-chip)", border: "1px solid var(--line-strong)", background: "var(--card)", font: "500 14px var(--font-ui)" }}>
        Try again
      </button>
    </div>
  );
}
