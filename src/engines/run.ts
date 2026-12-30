import type { DB } from "../db/db.js";
import type { Config, EngineId } from "../config/schema.js";
import { todayET } from "../db/db.js";
import { listPrompts } from "../prompts/store.js";
import { analyzeExecution } from "../analyze/pipeline.js";
import { ENGINES, FAILURE_STATUSES, type EngineResult, type EngineStatus, type RunJob } from "./types.js";
import { openChrome, type ChromeSession } from "./browser/cdp.js";
import { runInBrowser } from "./browser/driver.js";
import { apiAvailable, runViaApi } from "./api/index.js";
import { appendRunRecord, debug, emptyCounts, type RunRecord, type StatusCounts } from "../logs.js";

export type Driver = "cdp" | "api" | "auto";

export interface RunOptions {
  engines?: EngineId[];
  driver?: Driver;
  tag?: string;
  topicId?: string;
  limit?: number;
  /** Re-run even if today's execution exists. */
  force?: boolean;
  /** Skip the LLM analysis pass (faster, string-matching only). */
  llm?: boolean;
  /** false = baseline only (no persona variants). Default true. */
  personas?: boolean;
  date?: string;
  onEvent?: (e: RunEvent) => void;
  /**
   * Custom per-job driver (tests, other capture tools). When set, no Chrome is opened and
   * `driver` is reported as "custom".
   */
  ask?: (job: RunJob) => Promise<EngineResult>;
  /** Project root for runs.jsonl (defaults to the config's folder). */
  root?: string;
  /** Do not append to .getfound/logs/runs.jsonl. */
  noRunLog?: boolean;
}

export type RunEvent =
  | { type: "plan"; total: number; skipped: number; byEngine: Record<string, number> }
  | { type: "start"; job: RunJob; driver: string }
  | { type: "done"; job: RunJob; result: EngineResult; ms: number }
  | { type: "engine-blocked"; engine: EngineId; reason: string; remaining: number }
  | { type: "finish"; ok: number; failed: number; counts: StatusCounts; byEngine: Record<string, StatusCounts> };

export interface RunOutcome {
  /** ok rows stored (truncated included) */
  ok: number;
  /** blocked + selector_miss + error rows (empty is not a failure) */
  failed: number;
  counts: StatusCounts;
  byEngine: Record<string, StatusCounts>;
  /** 0 = clean, 2 = at least one blocked / selector_miss / error row */
  exitCode: 0 | 2;
}

/** Build the execution matrix: prompts × engines × regions × (no-persona + personas). */
export function planJobs(db: DB, cfg: Config, opts: RunOptions): { jobs: RunJob[]; skipped: number } {
  const runDate = opts.date ?? todayET();
  const engines = opts.engines ?? cfg.engines;
  let prompts = listPrompts(db, { tag: opts.tag, topicId: opts.topicId });
  if (opts.limit) prompts = prompts.slice(0, opts.limit);
  const personas = [{ id: "", description: "" }, ...(opts.personas === false ? [] : cfg.personas)];
  const exists = db.prepare(`SELECT status FROM executions WHERE prompt_id = ? AND engine = ? AND region = ? AND persona_id = ? AND run_date = ?`);
  const jobs: RunJob[] = [];
  let skipped = 0;
  for (const p of prompts)
    for (const engine of engines)
      for (const region of cfg.regions)
        for (const per of personas) {
          const row = exists.get(p.id, engine, region, per.id, runDate) as { status: string } | undefined;
          if (row && row.status === "ok" && !opts.force) {
            skipped++;
            continue;
          }
          const sentText = per.description ? `${per.description.trim()}\n\n${p.text}` : p.text;
          jobs.push({ promptId: p.id, promptText: p.text, sentText, engine, region, personaId: per.id, runDate });
        }
  return { jobs, skipped };
}

/** Seconds one browser execution takes on average (navigation, typing, streaming, pacing). */
export const SECONDS_PER_JOB = 30;

/** How big the daily matrix is and how long it takes; used by init, prompts generate and run --plan. */
export function jobBudget(cfg: Config, promptCount: number, opts: { engines?: EngineId[]; personas?: boolean } = {}): { jobs: number; minutes: number; overBudget: boolean; line: string } {
  const engines = (opts.engines ?? cfg.engines).length;
  const personas = 1 + (opts.personas === false ? 0 : cfg.personas.length);
  const jobs = promptCount * engines * cfg.regions.length * personas;
  const minutes = Math.round((jobs * SECONDS_PER_JOB) / 60);
  const overBudget = minutes > cfg.browser.maxDailyMinutes;
  const line = `${jobs} executions per day (${promptCount} prompts × ${engines} engines × ${cfg.regions.length} region${cfg.regions.length > 1 ? "s" : ""} × ${personas} persona variant${personas > 1 ? "s" : ""}) ≈ ${minutes} min through Chrome` + (overBudget ? ` — above browser.maxDailyMinutes (${cfg.browser.maxDailyMinutes}); pause prompts, drop personas (--no-personas) or use fewer engines` : "");
  return { jobs, minutes, overBudget, line };
}

/**
 * Store one execution. An `ok` row is never replaced by a non-ok row for the same key: a later
 * failed retry must not erase an answer we already have.
 */
export function storeExecution(db: DB, job: RunJob, driver: string, r: EngineResult, ms: number): number {
  db.prepare(
    `INSERT INTO executions (prompt_id, engine, region, persona_id, run_date, driver, model, status, answer_text, answer_html, screenshot_path, fanouts, error, duration_ms, truncated, analysis_status)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending')
     ON CONFLICT(prompt_id, engine, region, persona_id, run_date) DO UPDATE SET
       driver = excluded.driver, model = excluded.model, status = excluded.status, answer_text = excluded.answer_text,
       answer_html = excluded.answer_html, screenshot_path = excluded.screenshot_path, fanouts = excluded.fanouts,
       error = excluded.error, duration_ms = excluded.duration_ms, truncated = excluded.truncated,
       analysis_status = 'pending', created_at = datetime('now')
     WHERE executions.status <> 'ok' OR excluded.status = 'ok'`,
  ).run(job.promptId, job.engine, job.region, job.personaId, job.runDate, driver, r.model ?? null, r.status, r.answerText, JSON.stringify(r.citations), r.screenshotPath ?? null, JSON.stringify(r.fanouts), r.error ?? null, ms, r.truncated ? 1 : 0);
  return (db.prepare(`SELECT id FROM executions WHERE prompt_id = ? AND engine = ? AND region = ? AND persona_id = ? AND run_date = ?`).get(job.promptId, job.engine, job.region, job.personaId, job.runDate) as { id: number }).id;
}

const errorResult = (err: unknown): EngineResult => {
  const e = err instanceof Error ? err : new Error(String(err));
  return { answerText: "", citations: [], fanouts: [], status: "error", error: `${e.name}: ${e.message}`.slice(0, 500) };
};

/** Stop rule per engine: two walls in a row, or three selector misses in a row. */
export const STOP_AFTER = { blocked: 2, selector_miss: 3 } as const;

/**
 * Execute the matrix. Engines run one after another by default (browser.parallelEngines: true
 * runs one tab per engine at once); jobs within an engine always run serially.
 * Idempotent per (prompt, engine, region, persona, ET-day). Resumable: re-running skips ok rows.
 *
 *   job ─▶ ask ─▶ status ─▶ store ─▶ analyze(ok only)
 *     throw anywhere      → `error` row, the run continues
 *     2 blocked in a row  → engine stops, remaining jobs get `blocked` rows
 *     3 misses in a row   → engine stops, remaining jobs get `selector_miss` rows
 *     empty               → resets the blocked counter only; ok resets both
 */
export async function runAll(db: DB, cfg: Config, opts: RunOptions = {}): Promise<RunOutcome> {
  const emit = opts.onEvent ?? (() => {});
  const startedAt = new Date();
  const { jobs, skipped } = planJobs(db, cfg, opts);
  const byEngineJobs: Record<string, RunJob[]> = {};
  for (const j of jobs) (byEngineJobs[j.engine] ??= []).push(j);
  emit({ type: "plan", total: jobs.length, skipped, byEngine: Object.fromEntries(Object.entries(byEngineJobs).map(([k, v]) => [k, v.length])) });

  const counts = emptyCounts();
  const byEngine: Record<string, StatusCounts> = {};
  const bump = (engine: string, s: EngineStatus) => {
    counts[s]++;
    (byEngine[engine] ??= emptyCounts())[s]++;
  };
  const finish = (): RunOutcome => {
    const ok = counts.ok;
    const failed = counts.blocked + counts.selector_miss + counts.error;
    emit({ type: "finish", ok, failed, counts, byEngine });
    return { ok, failed, counts, byEngine, exitCode: failed ? 2 : 0 };
  };
  if (!jobs.length) return finish();

  const driver = opts.driver ?? "auto";
  const driverName = opts.ask ? "custom" : driver === "api" ? "api" : "cdp";
  const needBrowser = !opts.ask && driver !== "api";
  let chrome: ChromeSession | null = null;
  if (needBrowser) chrome = await openChrome(cfg);

  const runEngine = async (engineId: string, list: RunJob[]) => {
    const engine = engineId as EngineId;
    const store = (job: RunJob, r: EngineResult, ms: number) => {
      storeExecution(db, job, driverName, r, ms);
      bump(engine, r.status);
      emit({ type: "done", job, result: r, ms });
    };
    const failRest = (from: number, status: EngineStatus, reason: string) => {
      for (const job of list.slice(from)) store(job, { answerText: "", citations: [], fanouts: [], status, error: reason }, 0);
    };
    if (driver === "api" && !opts.ask && !apiAvailable(engine)) {
      emit({ type: "engine-blocked", engine, reason: "no API key for this engine", remaining: list.length });
      failRest(0, "error", `no API key for ${engine}`);
      return;
    }
    let page: Awaited<ReturnType<ChromeSession["context"]["newPage"]>> | null = null;
    try {
      if (chrome) page = await chrome.context.newPage();
      const ask = opts.ask ?? (driver === "api" ? (job: RunJob) => runViaApi(job, job.region) : (job: RunJob) => runInBrowser(page!, job, cfg));
      let blockedRun = 0,
        missRun = 0;
      for (let i = 0; i < list.length; i++) {
        const job = list[i];
        emit({ type: "start", job, driver: driverName });
        const t0 = Date.now();
        let r: EngineResult;
        try {
          r = await ask(job);
        } catch (err) {
          debug("run", `${engine} ${job.promptId} threw`, err);
          r = errorResult(err);
        }
        const ms = Date.now() - t0;
        try {
          const id = storeExecution(db, job, driverName, r, ms);
          bump(engine, r.status);
          if (r.status === "ok") {
            try {
              await analyzeExecution(db, cfg, id, { llm: opts.llm });
            } catch (err) {
              debug("run", `analysis of execution ${id} threw`, err);
            }
          }
        } catch (err) {
          debug("run", `storing ${engine} ${job.promptId} threw`, err);
          r = errorResult(err);
          bump(engine, "error");
        }
        emit({ type: "done", job, result: r, ms });

        if (r.status === "ok") (blockedRun = 0), (missRun = 0);
        else if (r.status === "empty") blockedRun = 0;
        else if (r.status === "blocked") blockedRun++;
        else if (r.status === "selector_miss") missRun++;
        const stop: EngineStatus | null = blockedRun >= STOP_AFTER.blocked ? "blocked" : missRun >= STOP_AFTER.selector_miss ? "selector_miss" : null;
        if (stop) {
          const remaining = list.length - i - 1;
          emit({ type: "engine-blocked", engine, reason: r.error ?? stop, remaining });
          failRest(i + 1, stop, `engine stopped after ${stop === "blocked" ? STOP_AFTER.blocked : STOP_AFTER.selector_miss} consecutive ${stop}: ${r.error ?? ""}`.trim());
          break;
        }
        // Human-ish pacing between prompts on the same engine.
        if (needBrowser && i < list.length - 1) await new Promise((res) => setTimeout(res, 1500 + Math.random() * 2500));
      }
    } catch (err) {
      // The engine itself failed (tab could not open, CDP dropped): every job not yet stored gets an error row.
      debug("run", `engine ${engine} failed`, err);
      const done = (byEngine[engine] ? Object.values(byEngine[engine]).reduce((a, b) => a + b, 0) : 0);
      emit({ type: "engine-blocked", engine, reason: errorResult(err).error!, remaining: list.length - done });
      failRest(done, "error", errorResult(err).error!);
    } finally {
      await page?.close().catch((err) => debug("run", "page close failed", err));
    }
  };

  try {
    const entries = Object.entries(byEngineJobs);
    if (cfg.browser.parallelEngines) await Promise.all(entries.map(([e, l]) => runEngine(e, l)));
    else for (const [e, l] of entries) await runEngine(e, l);
  } finally {
    await chrome?.close();
  }

  const out = finish();
  if (!opts.noRunLog) {
    const rec: RunRecord = { date: opts.date ?? todayET(), startedAt: startedAt.toISOString(), finishedAt: new Date().toISOString(), durationMs: Date.now() - startedAt.getTime(), driver: driverName, total: jobs.length, skipped, byEngine, counts };
    try {
      appendRunRecord(rec, opts.root);
    } catch (err) {
      debug("run", "could not append runs.jsonl", err);
    }
  }
  return out;
}

export const isFailure = (s: EngineStatus) => FAILURE_STATUSES.includes(s);

/** Manual ingest (Claude-in-Chrome path or pasted answers): store + analyze one answer. */
export async function ingestAnswer(db: DB, cfg: Config, args: { promptId: string; engine: EngineId; answerText: string; citations?: string[]; fanouts?: string[]; region?: string; personaId?: string; date?: string; driver?: string; llm?: boolean }): Promise<number> {
  const p = db.prepare(`SELECT text FROM prompts WHERE id = ?`).get(args.promptId) as { text: string } | undefined;
  if (!p) throw new Error(`unknown prompt id ${args.promptId}`);
  const job: RunJob = { promptId: args.promptId, promptText: p.text, sentText: p.text, engine: args.engine, region: args.region ?? cfg.regions[0], personaId: args.personaId ?? "", runDate: args.date ?? todayET() };
  const id = storeExecution(db, job, args.driver ?? "manual", { answerText: args.answerText, citations: args.citations ?? [], fanouts: args.fanouts ?? [], status: args.answerText.trim() ? "ok" : "empty" }, 0);
  await analyzeExecution(db, cfg, id, { llm: args.llm });
  return id;
}

export { ENGINES };
