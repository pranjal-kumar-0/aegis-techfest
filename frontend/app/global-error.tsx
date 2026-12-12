"use client";

export default function GlobalError({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <html lang="en">
      <body style={{ margin: 0, padding: 64, fontFamily: "system-ui, sans-serif", color: "#0b0d12" }}>
        <h1>Something went wrong</h1>
        <p>The app failed to load.</p>
        <button type="button" onClick={reset}>
          Try again
        </button>
      </body>
    </html>
  );
}
