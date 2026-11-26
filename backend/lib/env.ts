import fs from "node:fs";
import path from "node:path";

/** Minimal .env reader so scripts need no extra dependency. Values are never logged. */
export function loadEnv(file = path.resolve(import.meta.dirname, "../.env")) {
  if (!fs.existsSync(file)) return;
  for (const line of fs.readFileSync(file, "utf8").split("\n")) {
    const m = /^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/.exec(line);
    if (m && process.env[m[1]!] === undefined) process.env[m[1]!] = m[2]!.replace(/^["']|["']$/g, "");
  }
}
