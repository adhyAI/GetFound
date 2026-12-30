import type { DatabaseSync as DatabaseSyncT } from "node:sqlite";
import path from "node:path";
import { dataDir } from "../config/load.js";
import { SCHEMA_SQL } from "./schema.js";

export type DB = DatabaseSyncT;

// Loaded via process.getBuiltinModule so bundlers never rewrite the "node:sqlite" specifier.
const { DatabaseSync } = (process as any).getBuiltinModule("node:sqlite") as typeof import("node:sqlite");

/**
 * Additive migrations for databases created by older versions. SCHEMA_SQL already contains the
 * final shape for new databases; each step here only has to bring an old table up to it and is
 * guarded so it can run on any database (idempotent).
 *
 *   v0.2 db ──▶ 1: executions.truncated ──▶ 2: executions.analysis_status (+ backfill) ──▶ 3: gtm_evidence ──▶ current
 */
export const MIGRATIONS: { version: number; up: (db: DB) => void }[] = [
  {
    version: 1,
    up: (db) => {
      if (!hasColumn(db, "executions", "truncated")) db.exec(`ALTER TABLE executions ADD COLUMN truncated INTEGER NOT NULL DEFAULT 0`);
    },
  },
  {
    version: 2,
    up: (db) => {
      if (!hasColumn(db, "executions", "analysis_status")) {
        db.exec(`ALTER TABLE executions ADD COLUMN analysis_status TEXT NOT NULL DEFAULT 'pending'`);
        // Rows that already carry Claude claims had a full analysis; everything else awaits one.
        db.exec(`UPDATE executions SET analysis_status = 'full' WHERE status = 'ok' AND id IN (SELECT DISTINCT execution_id FROM claims)`);
      }
    },
  },
  {
    version: 3,
    // v0.4 gap finder. SCHEMA_SQL creates the table with IF NOT EXISTS; this step only records the version.
    up: (db) => {
      if (!hasTable(db, "gtm_evidence")) db.exec(`CREATE TABLE gtm_evidence (id TEXT PRIMARY KEY, run_date TEXT NOT NULL, source TEXT NOT NULL, url TEXT NOT NULL, author TEXT, posted_at TEXT, text TEXT NOT NULL, title TEXT, weight REAL, rival TEXT, seed TEXT NOT NULL)`);
    },
  },
];

export function hasTable(db: DB, table: string): boolean {
  return !!db.prepare(`SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = ?`).get(table);
}

export function hasColumn(db: DB, table: string, column: string): boolean {
  return (db.prepare(`PRAGMA table_info(${table})`).all() as { name: string }[]).some((c) => c.name === column);
}

export function schemaVersion(db: DB): number {
  return ((db.prepare(`SELECT MAX(version) AS v FROM schema_version`).get() as { v: number | null }).v ?? 0);
}

/** Create missing tables and apply pending migrations. Safe to call on every open. */
export function migrate(db: DB): void {
  db.exec(SCHEMA_SQL);
  const applied = schemaVersion(db);
  for (const m of MIGRATIONS) {
    if (m.version <= applied) continue;
    m.up(db);
    db.prepare(`INSERT OR IGNORE INTO schema_version (version) VALUES (?)`).run(m.version);
  }
}

export function openDb(root?: string): DB {
  const file = path.join(dataDir(root), "getfound.db");
  const db = new DatabaseSync(file);
  migrate(db);
  return db;
}

export function openMemoryDb(): DB {
  const db = new DatabaseSync(":memory:");
  migrate(db);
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
