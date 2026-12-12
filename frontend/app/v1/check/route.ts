/**
 * Same-origin proxy for POST /v1/check so the API key never ships to the browser.
 * Forwards the body, adds the bearer key when AEGIS_API_KEY is set, and passes the status,
 * JSON body and x-request-id back.
 */
export const dynamic = "force-dynamic";

const API = process.env.AEGIS_API ?? "http://localhost:4000";

function failure(status: number, message: string): Response {
  const requestId = crypto.randomUUID();
  return Response.json({ error: { code: "internal", message }, requestId }, { status, headers: { "x-request-id": requestId } });
}

export async function POST(req: Request): Promise<Response> {
  const body = await req.text();
  const headers: Record<string, string> = { "content-type": "application/json" };
  const key = process.env.AEGIS_API_KEY;
  if (key) headers.authorization = `Bearer ${key}`;
  const rid = req.headers.get("x-request-id");
  if (rid) headers["x-request-id"] = rid;
  let res: Response;
  try {
    res = await fetch(`${API}/v1/check`, { method: "POST", headers, body, signal: AbortSignal.timeout(10_000) });
  } catch {
    return failure(502, "The API is not reachable.");
  }
  const out = new Headers({ "content-type": res.headers.get("content-type") ?? "application/json" });
  const id = res.headers.get("x-request-id");
  if (id) out.set("x-request-id", id);
  return new Response(await res.text(), { status: res.status, headers: out });
}
