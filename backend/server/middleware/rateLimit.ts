import { getConnInfo } from "@hono/node-server/conninfo";
import type { Context, MiddlewareHandler } from "hono";
import type { Env } from "../types";
import { apiError } from "./errors";

function clientKey(c: Context<Env>, trustProxy: boolean, apiKey: string | undefined): string {
  if (apiKey && c.req.header("authorization") === `Bearer ${apiKey}`) return "key";
  if (trustProxy) {
    const xff = c.req.header("x-forwarded-for")?.split(",")[0]?.trim();
    if (xff) return `ip:${xff}`;
  }
  try {
    return `ip:${getConnInfo(c).remote.address ?? "unknown"}`;
  } catch {
    return "ip:unknown";
  }
}

/** Fixed window of one minute per client. `limit` 0 disables it. */
export const rateLimit = (limit: number, trustProxy: boolean, apiKey: string | undefined, now: () => number = Date.now): MiddlewareHandler<Env> => {
  const hits = new Map<string, { windowStart: number; n: number }>();
  return async (c, next) => {
    if (limit <= 0) return next();
    const t = now();
    const key = clientKey(c, trustProxy, apiKey);
    let e = hits.get(key);
    if (!e || t - e.windowStart >= 60_000) {
      e = { windowStart: t, n: 0 };
      hits.set(key, e);
      if (hits.size > 10_000) for (const [k, v] of hits) if (t - v.windowStart >= 60_000) hits.delete(k);
    }
    e.n++;
    if (e.n > limit) {
      c.header("retry-after", String(Math.max(1, Math.ceil((e.windowStart + 60_000 - t) / 1000))));
      return apiError(c, 429, "rate_limited", "Too many requests. Slow down and retry.");
    }
    return next();
  };
};
