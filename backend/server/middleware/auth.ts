import { createHash, timingSafeEqual } from "node:crypto";
import type { MiddlewareHandler } from "hono";
import type { Env } from "../types";
import { apiError } from "./errors";

const digest = (s: string) => createHash("sha256").update(s).digest();

/** Constant-time Bearer check. Does nothing when no key is configured. */
export const auth = (apiKey: string | undefined): MiddlewareHandler<Env> => async (c, next) => {
  if (!apiKey) return next();
  const h = c.req.header("authorization") ?? "";
  const m = /^Bearer\s+(.+)$/i.exec(h);
  const ok = m ? timingSafeEqual(digest(m[1]!.trim()), digest(apiKey)) : false;
  if (!ok) {
    c.header("www-authenticate", "Bearer");
    return apiError(c, 401, "unauthorized", "Missing or invalid API key.");
  }
  return next();
};
