export type Level = "debug" | "info" | "warn" | "error";
const ORDER: Record<Level, number> = { debug: 10, info: 20, warn: 30, error: 40 };
let threshold: Level = "info";
let silent = false;

export const setLogLevel = (l: Level) => {
  threshold = l;
};
export const setLogSilent = (s: boolean) => {
  silent = s;
};

/** One JSON line on stdout. Callers must never pass bodies or keys in `fields`. */
export function log(level: Level, msg: string, fields?: Record<string, unknown>): void {
  if (silent || ORDER[level] < ORDER[threshold]) return;
  process.stdout.write(JSON.stringify({ ts: new Date().toISOString(), level, msg, ...fields }) + "\n");
}
