import fs from "node:fs";
import path from "node:path";
import { indexDb, type DbIndex } from "../core/db";
import type { Db } from "../core/types";
import { dataDir } from "./data";
import { log } from "../server/log";

/** The built-in tau2 retail database, or null when `npm run preprocess` has not been run. */
export function loadReference(): { index: DbIndex; dataset: string } | null {
  const dir = path.join(dataDir(), "compact");
  const dbFile = path.join(dir, "db.json");
  if (!fs.existsSync(dbFile)) {
    log("warn", "reference dataset not found, only records mode is available", { dir });
    return null;
  }
  let commit = "unknown";
  try {
    const meta = JSON.parse(fs.readFileSync(path.join(dir, "meta.json"), "utf8")) as { tau2Commit?: string };
    if (meta.tau2Commit) commit = meta.tau2Commit.slice(0, 8);
  } catch {
    /* meta is optional */
  }
  return { index: indexDb(JSON.parse(fs.readFileSync(dbFile, "utf8")) as Db), dataset: `tau2-retail@${commit}` };
}
