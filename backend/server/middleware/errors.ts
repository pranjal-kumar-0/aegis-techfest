import type { Context, ErrorHandler, NotFoundHandler } from "hono";
import type { ContentfulStatusCode } from "hono/utils/http-status";
import { log } from "../log";
import type { Env } from "../types";

export type ApiErrorCode = "invalid_request" | "unauthorized" | "payload_too_large" | "rate_limited" | "not_found" | "internal";
export type Issue = { path: string; message: string };

export function apiError(c: Context<Env>, status: ContentfulStatusCode, code: ApiErrorCode, message: string, issues?: Issue[]) {
  const error: { code: ApiErrorCode; message: string; issues?: Issue[] } = { code, message };
  if (issues) error.issues = issues;
  return c.json({ error, requestId: c.get("requestId") ?? "" }, status);
}

export const onError = (production: boolean): ErrorHandler<Env> => (err, c) => {
  log("error", "unhandled error", { reqId: c.get("requestId"), error: err.message, ...(production ? {} : { stack: err.stack }) });
  return apiError(c, 500, "internal", "Internal error.");
};

export const onNotFound: NotFoundHandler<Env> = (c) => apiError(c, 404, "not_found", `No route for ${c.req.method} ${c.req.path}.`);
