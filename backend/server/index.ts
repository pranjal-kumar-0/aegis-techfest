import { serve } from "@hono/node-server";
import { loadEnv } from "../lib/env";
import { loadReference } from "../lib/reference";
import { createApp, ENGINE_VERSION } from "./app";
import { loadConfig } from "./config";
import { log, setLogLevel } from "./log";

loadEnv();
const config = loadConfig();
setLogLevel(config.logLevel);

const ref = loadReference();
let shuttingDown = false;
const app = createApp(config, { reference: ref?.index ?? null, dataset: ref?.dataset ?? null, isShuttingDown: () => shuttingDown });

const server = serve({ fetch: app.fetch, port: config.port, hostname: config.host }, (info) => {
  log("info", "listening", { port: info.port, host: config.host, engine: ENGINE_VERSION, reference: ref?.dataset ?? null, auth: Boolean(config.apiKey) });
});

function shutdown(signal: string) {
  if (shuttingDown) return;
  shuttingDown = true;
  log("info", "shutting down", { signal });
  setTimeout(() => process.exit(1), 10_000).unref();
  server.close(() => process.exit(0));
}
process.on("SIGTERM", () => shutdown("SIGTERM"));
process.on("SIGINT", () => shutdown("SIGINT"));
