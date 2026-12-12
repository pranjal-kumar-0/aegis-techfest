export default function Loading() {
  return (
    <div className="container" style={{ padding: "64px 0" }} aria-busy="true" aria-label="Loading">
      <div style={{ height: 56, width: "40%", borderRadius: "var(--r-well)", background: "var(--line)", opacity: 0.6 }} />
      <div style={{ marginTop: 24, height: 280, borderRadius: "var(--r-card)", background: "var(--line)", opacity: 0.4 }} />
    </div>
  );
}
