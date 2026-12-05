/** Code samples for the exact request on the Try it page. */
import type { CheckRequest } from "./v1";

export const PUBLIC_URL = process.env.NEXT_PUBLIC_AEGIS_PUBLIC_URL ?? "http://localhost:4000";

const json = (v: unknown): string => JSON.stringify(v, null, 2);

export function curlFor(req: CheckRequest, baseUrl: string = PUBLIC_URL): string {
  const body = json(req).replace(/'/g, "'\\''");
  return [
    `curl -s -X POST ${baseUrl}/v1/check \\`,
    `  -H 'content-type: application/json' \\`,
    `  -H "authorization: Bearer $AEGIS_API_KEY" \\`,
    `  -d '${body}'`,
  ].join("\n");
}

export function tsFor(req: CheckRequest, baseUrl: string = PUBLIC_URL): string {
  return [
    `import { createAegis } from "@aegis/guard";`,
    ``,
    `const aegis = createAegis({ url: "${baseUrl}", apiKey: process.env.AEGIS_API_KEY });`,
    ``,
    `const result = await aegis.check(${json(req)});`,
    ``,
    `console.log(result.decision, result.reason);`,
  ].join("\n");
}

/** A JSON value as a Python literal. */
function py(v: unknown, depth = 0): string {
  const pad = "    ".repeat(depth + 1);
  const end = "    ".repeat(depth);
  if (v === null || v === undefined) return "None";
  if (typeof v === "boolean") return v ? "True" : "False";
  if (typeof v === "number") return String(v);
  if (typeof v === "string") return JSON.stringify(v);
  if (Array.isArray(v)) return v.length ? `[\n${v.map((x) => `${pad}${py(x, depth + 1)}`).join(",\n")},\n${end}]` : "[]";
  const entries = Object.entries(v as Record<string, unknown>).filter(([, x]) => x !== undefined);
  return entries.length ? `{\n${entries.map(([k, x]) => `${pad}${JSON.stringify(k)}: ${py(x, depth + 1)}`).join(",\n")},\n${end}}` : "{}";
}

export function pythonFor(req: CheckRequest, baseUrl: string = PUBLIC_URL): string {
  const extra = [req.userId ? `    user_id=${JSON.stringify(req.userId)},` : "", req.state ? `    state=${py(req.state, 1)},` : "", req.profile ? `    profile=${JSON.stringify(req.profile)},` : ""].filter(Boolean);
  return [
    `import os`,
    `from aegis_client import Aegis`,
    ``,
    `aegis = Aegis("${baseUrl}", api_key=os.environ.get("AEGIS_API_KEY"))`,
    ``,
    `result = aegis.check(`,
    `    messages=${py(req.messages, 1)},`,
    `    call=${py(req.call, 1)},`,
    ...extra,
    `)`,
    ``,
    `print(result["decision"], result["reason"])`,
  ].join("\n");
}
