/**
 * Files GetFound writes under .getfound/logs/:
 *   runs.jsonl          one JSON line per `getfound run` (counts per engine and status) — doctor and weekly read the last 7
 *   debug-<date>.log    swallowed exceptions, only when GETFOUND_DEBUG=1 or --debug; pruned after 7 days
 *   run-<date>.log      stdout of scheduled runs (written by the scheduler entry, pruned after 30 days)
 */
import fs from "node:fs";
import path from "node:path";
import { dataDir } from "./config/load.js";
import type { EngineStatus } from "./engines/types.js";

export function logsDir(root?: string): string {
  const d = path.join(dataDir(root), "logs");
  fs.mkdirSync(d, { recursive: true });
  return d;
}

const localDate = (d = new Date()) => new Intl.DateTimeFormat("en-CA", { year: "numeric", month: "2-digit", day: "2-digit" }).format(d);

export function debugEnabled(): boolean {
  return process.env.GETFOUND_DEBUG === "1" || process.env.GETFOUND_DEBUG === "true";
}

export function enableDebug(): void {
  process.env.GETFOUND_DEBUG = "1";
}

let pruned = false;
/**
 * Record a swallowed error. Every `catch {}` that keeps the program going calls this, so a
 * silent failure can always be traced with GETFOUND_DEBUG=1 (or --debug).
 */
export function debug(scope: string, msg: string, err?: unknown, root?: string): void {
  if (!debugEnabled()) return;
  try {
    const dir = logsDir(root);
    if (!pruned) {
      pruned = true;
      pruneLogs(dir, /^debug-\d{4}-\d{2}-\d{2}\.log$/, 7);
      pruneLogs(dir, /^run-\d{4}-\d{2}-\d{2}\.log$/, 30);
    }
    const e = err instanceof Error ? `${err.name}: ${err.message.split("\n")[0]}` : err !== undefined ? String(err) : "";
    fs.appendFileSync(path.join(dir, `debug-${localDate()}.log`), `${new Date().toISOString()} [${scope}] ${msg}${e ? " — " + e : ""}\n`);
  } catch {
    /* logging must never break the program */
  }
}

export function pruneLogs(dir: string, pattern: RegExp, keepDays: number): void {
  const cutoff = Date.now() - keepDays * 86400000;
  for (const f of fs.readdirSync(dir)) {
    if (!pattern.test(f)) continue;
    try {
      if (fs.statSync(path.join(dir, f)).mtimeMs < cutoff) fs.unlinkSync(path.join(dir, f));
    } catch {
      /* ignore */
    }
  }
}

// ---------- runs.jsonl ----------
export type StatusCounts = Record<EngineStatus, number>;
export const emptyCounts = (): StatusCounts => ({ ok: 0, empty: 0, blocked: 0, selector_miss: 0, error: 0 });

export interface RunRecord {
  /** ET run date the executions were stored under */
  date: string;
  startedAt: string;
  finishedAt: string;
  durationMs: number;
  driver: string;
  total: number;
  skipped: number;
  byEngine: Record<string, StatusCounts>;
  counts: StatusCounts;
}

export function appendRunRecord(rec: RunRecord, root?: string): string {
  const file = path.join(logsDir(root), "runs.jsonl");
  fs.appendFileSync(file, JSON.stringify(rec) + "\n");
  return file;
}

export function readRunRecords(n = 7, root?: string): RunRecord[] {
  const file = path.join(logsDir(root), "runs.jsonl");
  if (!fs.existsSync(file)) return [];
  const lines = fs.readFileSync(file, "utf8").split("\n").filter(Boolean);
  const out: RunRecord[] = [];
  for (const l of lines.slice(-n)) {
    try {
      out.push(JSON.parse(l));
    } catch (err) {
      debug("runlog", `bad line in runs.jsonl`, err, root);
    }
  }
  return out;
}

/** The local canary: anything in the last runs that a person should look at. */
export function runHealth(recs: RunRecord[]): { ok: boolean; notes: string[] } {
  const notes: string[] = [];
  if (!recs.length) return { ok: true, notes: ["no runs recorded yet"] };
  for (const r of recs) {
    const bad = Object.entries(r.byEngine).filter(([, c]) => c.selector_miss > 0).map(([e, c]) => `${e} ${c.selector_miss} selector_miss`);
    if (bad.length) notes.push(`${r.date}: ${bad.join(", ")} — run \`getfound doctor --engines\``);
    const zero = Object.entries(r.byEngine).filter(([, c]) => c.ok === 0 && Object.values(c).some((n) => n > 0)).map(([e]) => e);
    if (zero.length) notes.push(`${r.date}: zero ok answers on ${zero.join(", ")}`);
    if (r.counts.blocked > 0) notes.push(`${r.date}: ${r.counts.blocked} blocked — run \`getfound login --check\``);
  }
  return { ok: notes.length === 0, notes };
}
