import type { DatabaseSync as DatabaseSyncT } from "node:sqlite";
import path from "node:path";
import { dataDir } from "../config/load.js";
import { SCHEMA_SQL } from "./schema.js";

export type DB = DatabaseSyncT;

// Loaded via process.getBuiltinModule so bundlers never rewrite the "node:sqlite" specifier.
const { DatabaseSync } = (process as any).getBuiltinModule("node:sqlite") as typeof import("node:sqlite");

export function openDb(root?: string): DB {
  const file = path.join(dataDir(root), "getfound.db");
  const db = new DatabaseSync(file);
  db.exec(SCHEMA_SQL);
  return db;
}

export function openMemoryDb(): DB {
  const db = new DatabaseSync(":memory:");
  db.exec(SCHEMA_SQL);
  return db;
}

/** Today's date in America/New_York as YYYY-MM-DD (Profound counts days in Eastern Time). */
export function todayET(d = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "America/New_York", year: "numeric", month: "2-digit", day: "2-digit" }).format(d);
}

export function daysAgoET(n: number): string {
  const d = new Date();
  d.setUTCDate(d.getUTCDate() - n);
  return todayET(d);
}

/** Parse "30d" / "2w" / "YYYY-MM-DD" into a start date (ET). */
export function sinceToDate(since: string | undefined, fallbackDays = 30): string {
  if (!since) return daysAgoET(fallbackDays);
  if (/^\d{4}-\d{2}-\d{2}$/.test(since)) return since;
  const m = /^(\d+)([dw])$/.exec(since);
  if (!m) throw new Error(`Bad --since value "${since}". Use 7d, 4w or YYYY-MM-DD.`);
  const n = Number(m[1]) * (m[2] === "w" ? 7 : 1);
  return daysAgoET(n);
}
