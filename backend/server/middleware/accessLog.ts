import type { MiddlewareHandler } from "hono";
import { log } from "../log";
import type { Env } from "../types";

export const accessLog = (): MiddlewareHandler<Env> => async (c, next) => {
  const t = performance.now();
  await next();
  log("info", "request", {
    reqId: c.get("requestId"),
    method: c.req.method,
    path: c.req.path,
    status: c.res.status,
    ms: Math.round((performance.now() - t) * 100) / 100,
    decision: c.get("decision"),
  });
};
