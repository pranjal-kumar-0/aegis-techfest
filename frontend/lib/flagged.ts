/** Argument keys that a failing or asking check points at, by evidence key or by a value named in its message. */
type CheckLike = { status: string; message: string; evidence?: Record<string, unknown> };

export function flaggedKeys(args: Record<string, unknown>, checks: CheckLike[]): string[] {
  const bad = checks.filter((c) => c.status === "fail" || c.status === "ask" || c.status === "warn");
  if (!bad.length) return [];
  const out = new Set<string>();
  for (const [k, v] of Object.entries(args)) {
    const values = (Array.isArray(v) ? v : [v]).filter((x): x is string => typeof x === "string" && x.length > 2);
    for (const c of bad) {
      const text = `${c.message} ${c.evidence ? JSON.stringify(c.evidence) : ""}`;
      if ((c.evidence && k in c.evidence) || values.some((x) => text.includes(x))) out.add(k);
    }
  }
  return [...out];
}
