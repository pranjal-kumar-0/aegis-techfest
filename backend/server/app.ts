import { Hono } from "hono";
import { bodyLimit } from "hono/body-limit";
import { cors } from "hono/cors";
import pkg from "../package.json";
import type { DbIndex } from "../core/db";
import { api } from "./routes";
import type { Config } from "./config";
import { accessLog } from "./middleware/accessLog";
import { auth } from "./middleware/auth";
import { apiError, onError, onNotFound } from "./middleware/errors";
import { rateLimit } from "./middleware/rateLimit";
import { requestIdMw } from "./middleware/requestId";
import type { Env } from "./types";
import { buildOpenApi } from "./v1/openapi";
import { createV1 } from "./v1/check";

export const ENGINE_VERSION: string = pkg.version;

export type AppDeps = {
  reference?: DbIndex | null;
  dataset?: string | null;
  isShuttingDown?: () => boolean;
};

export function createApp(config: Config, deps: AppDeps = {}): Hono<Env> {
  const reference = deps.reference ?? null;
  const dataset = reference ? (deps.dataset ?? null) : null;
  const app = new Hono<Env>();

  app.use("*", requestIdMw());
  app.use("*", accessLog());
  const origins = config.corsOrigins;
  const corsMw = cors({
    origin: origins.includes("*") ? "*" : [...origins],
    exposeHeaders: ["x-request-id", "aegis-version", "retry-after"],
    allowHeaders: ["content-type", "authorization", "x-request-id"],
  });
  app.use("/v1/*", corsMw);
  app.use("/api/*", corsMw);
  app.use("*", async (c, next) => {
    c.header("aegis-version", ENGINE_VERSION);
    await next();
  });

  app.get("/healthz", (c) => c.json({ ok: true }));
  app.get("/readyz", (c) => {
    if (deps.isShuttingDown?.()) return c.json({ ok: false }, 503);
    return c.json({ ok: true, reference: { loaded: reference !== null, dataset } });
  });

  const openapi = buildOpenApi(ENGINE_VERSION);
  app.use(
    "/v1/*",
    bodyLimit({
      maxSize: config.maxBodyKb * 1024,
      onError: (c) => apiError(c as never, 413, "payload_too_large", `Body exceeds ${config.maxBodyKb} KB.`),
    }),
  );
  app.get("/v1/openapi.json", (c) => c.json(openapi));
  app.use("/v1/check", rateLimit(config.rateLimit, config.trustProxy, config.apiKey));
  app.use("/v1/check", auth(config.apiKey));
  app.route("/v1", createV1({ reference, dataset, engine: ENGINE_VERSION }));

  app.route("/api", api as unknown as Hono<Env>);
  app.get("/", (c) => c.text("aegis backend"));

  app.onError(onError(config.production));
  app.notFound(onNotFound);
  return app;
}
