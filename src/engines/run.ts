import type { DB } from "../db/db.js";
import type { Config, EngineId } from "../config/schema.js";
import { todayET } from "../db/db.js";
import { listPrompts } from "../prompts/store.js";
import { analyzeExecution } from "../analyze/pipeline.js";
import { ENGINES, type EngineResult, type RunJob } from "./types.js";
import { openChrome } from "./browser/cdp.js";
import { runInBrowser } from "./browser/driver.js";
import { apiAvailable, runViaApi } from "./api/index.js";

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
  date?: string;
  onEvent?: (e: RunEvent) => void;
}

export type RunEvent =
  | { type: "plan"; total: number; skipped: number; byEngine: Record<string, number> }
  | { type: "start"; job: RunJob; driver: string }
  | { type: "done"; job: RunJob; result: EngineResult; ms: number }
  | { type: "engine-blocked"; engine: EngineId; reason: string }
  | { type: "finish"; ok: number; failed: number };

/** Build the execution matrix: prompts × engines × regions × (no-persona + personas). */
export function planJobs(db: DB, cfg: Config, opts: RunOptions): { jobs: RunJob[]; skipped: number } {
  const runDate = opts.date ?? todayET();
  const engines = opts.engines ?? cfg.engines;
  let prompts = listPrompts(db, { tag: opts.tag, topicId: opts.topicId });
  if (opts.limit) prompts = prompts.slice(0, opts.limit);
  const personas = [{ id: "", description: "" }, ...cfg.personas];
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

export function storeExecution(db: DB, job: RunJob, driver: string, r: EngineResult, ms: number): number {
  db.prepare(
    `INSERT INTO executions (prompt_id, engine, region, persona_id, run_date, driver, model, status, answer_text, answer_html, screenshot_path, fanouts, error, duration_ms)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
     ON CONFLICT(prompt_id, engine, region, persona_id, run_date) DO UPDATE SET
       driver = excluded.driver, model = excluded.model, status = excluded.status, answer_text = excluded.answer_text,
       answer_html = excluded.answer_html, screenshot_path = excluded.screenshot_path, fanouts = excluded.fanouts,
       error = excluded.error, duration_ms = excluded.duration_ms, created_at = datetime('now')`,
  ).run(job.promptId, job.engine, job.region, job.personaId, job.runDate, driver, r.model ?? null, r.status, r.answerText, JSON.stringify(r.citations), r.screenshotPath ?? null, JSON.stringify(r.fanouts), r.error ?? null, ms);
  return (db.prepare(`SELECT id FROM executions WHERE prompt_id = ? AND engine = ? AND region = ? AND persona_id = ? AND run_date = ?`).get(job.promptId, job.engine, job.region, job.personaId, job.runDate) as { id: number }).id;
}

/**
 * Execute the matrix. Engines run in parallel (one tab each); jobs within an engine run serially.
 * Idempotent per (prompt, engine, region, persona, ET-day). Resumable: re-running skips finished rows.
 */
export async function runAll(db: DB, cfg: Config, opts: RunOptions = {}): Promise<{ ok: number; failed: number }> {
  const emit = opts.onEvent ?? (() => {});
  const { jobs, skipped } = planJobs(db, cfg, opts);
  const byEngine: Record<string, RunJob[]> = {};
  for (const j of jobs) (byEngine[j.engine] ??= []).push(j);
  emit({ type: "plan", total: jobs.length, skipped, byEngine: Object.fromEntries(Object.entries(byEngine).map(([k, v]) => [k, v.length])) });
  if (!jobs.length) {
    emit({ type: "finish", ok: 0, failed: 0 });
    return { ok: 0, failed: 0 };
  }

  const driver = opts.driver ?? "auto";
  const needBrowser = Object.keys(byEngine).some((e) => driver === "cdp" || (driver === "auto" && !apiAvailable(e as EngineId)));
  let ok = 0,
    failed = 0;
  const chrome = needBrowser ? await openChrome(cfg) : null;

  try {
    await Promise.all(
      Object.entries(byEngine).map(async ([engineId, list]) => {
        const engine = engineId as EngineId;
        const useApi = driver === "api" || (driver === "auto" && apiAvailable(engine) && false /* auto prefers front-end; api only when forced */);
        if (driver === "api" && !apiAvailable(engine)) {
          emit({ type: "engine-blocked", engine, reason: "no API key for this engine" });
          failed += list.length;
          return;
        }
        const page = useApi ? null : await chrome!.context.newPage();
        let consecutiveBlocked = 0;
        for (const job of list) {
          emit({ type: "start", job, driver: useApi ? "api" : "cdp" });
          const t0 = Date.now();
          const r = useApi ? await runViaApi(job, job.region) : await runInBrowser(page!, job, cfg);
          const ms = Date.now() - t0;
          const id = storeExecution(db, job, useApi ? "api" : "cdp", r, ms);
          if (r.status === "ok") {
            ok++;
            consecutiveBlocked = 0;
            await analyzeExecution(db, cfg, id, { llm: opts.llm });
          } else {
            failed++;
            if (r.status === "blocked") consecutiveBlocked++;
          }
          emit({ type: "done", job, result: r, ms });
          if (consecutiveBlocked >= 2) {
            emit({ type: "engine-blocked", engine, reason: r.error ?? "blocked" });
            failed += list.length - list.indexOf(job) - 1;
            break;
          }
          // Human-ish pacing between prompts on the same engine.
          if (!useApi) await new Promise((res) => setTimeout(res, 1500 + Math.random() * 2500));
        }
        await page?.close().catch(() => {});
      }),
    );
  } finally {
    await chrome?.close();
  }
  emit({ type: "finish", ok, failed });
  return { ok, failed };
}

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
