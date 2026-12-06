import { z } from "zod";

const flag = z.enum(["0", "1"]).default("0").transform((v) => v === "1");

const Env = z.object({
  PORT: z.coerce.number().int().min(0).max(65535).default(4000),
  HOST: z.string().min(1).default("0.0.0.0"),
  AEGIS_API_KEY: z.string().optional(),
  AEGIS_CORS_ORIGINS: z.string().default("*"),
  AEGIS_RATE_LIMIT: z.coerce.number().int().min(0).default(120),
  AEGIS_MAX_BODY_KB: z.coerce.number().int().min(1).default(1024),
  AEGIS_TRUST_PROXY: flag,
  LOG_LEVEL: z.enum(["debug", "info", "warn", "error"]).default("info"),
});

export type Config = Readonly<{
  port: number;
  host: string;
  apiKey: string | undefined;
  corsOrigins: readonly string[];
  rateLimit: number;
  maxBodyKb: number;
  trustProxy: boolean;
  logLevel: "debug" | "info" | "warn" | "error";
  production: boolean;
}>;

/** Throws a ZodError-derived Error with a readable message when the environment is invalid. */
export function parseConfig(env: Record<string, string | undefined>): Config {
  const blank = Object.fromEntries(Object.entries(env).filter(([, v]) => v !== undefined && v !== ""));
  const r = Env.safeParse(blank);
  if (!r.success) {
    const lines = r.error.issues.map((i) => `  ${i.path.join(".")}: ${i.message}`);
    throw new Error(`Invalid environment:\n${lines.join("\n")}`);
  }
  const e = r.data;
  return Object.freeze({
    port: e.PORT,
    host: e.HOST,
    apiKey: e.AEGIS_API_KEY,
    corsOrigins: Object.freeze(e.AEGIS_CORS_ORIGINS.split(",").map((s) => s.trim()).filter(Boolean)),
    rateLimit: e.AEGIS_RATE_LIMIT,
    maxBodyKb: e.AEGIS_MAX_BODY_KB,
    trustProxy: e.AEGIS_TRUST_PROXY,
    logLevel: e.LOG_LEVEL,
    production: env.NODE_ENV === "production",
  });
}

export function loadConfig(env: Record<string, string | undefined> = process.env): Config {
  try {
    return parseConfig(env);
  } catch (err) {
    console.error(err instanceof Error ? err.message : String(err));
    process.exit(1);
  }
}
