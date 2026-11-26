import fs from "node:fs";
import path from "node:path";
import { indexDb, type DbIndex } from "../core/db";
import type { Db, GoldTask, IndexEntry, Trajectory } from "../core/types";

/** Data root: AEGIS_DATA_DIR, else backend/data (same for tsx and the bundled dist/server.js). */
export const dataDir = (): string => path.resolve(process.env.AEGIS_DATA_DIR ?? path.resolve(import.meta.dirname, "../data"));

const ROOT = path.join(dataDir(), "compact");

const cache = new Map<string, unknown>();
function load<T>(rel: string): T {
  let v = cache.get(rel);
  if (!v) {
    v = JSON.parse(fs.readFileSync(path.join(ROOT, rel), "utf8"));
    cache.set(rel, v);
  }
  return v as T;
}

export const loadDb = (): DbIndex => {
  let v = cache.get("dbindex") as DbIndex | undefined;
  if (!v) {
    v = indexDb(load<Db>("db.json"));
    cache.set("dbindex", v);
  }
  return v;
};
export const loadGold = () => load<GoldTask[]>("gold.json");
export const loadIndex = () => load<IndexEntry[]>("index.json");
export const loadTraj = (id: string): Trajectory => {
  if (!/^[\w.\-]+__\d+__\d+$/.test(id)) throw new Error("bad trajectory id");
  return JSON.parse(fs.readFileSync(path.join(ROOT, "traj", `${id}.json`), "utf8"));
};
