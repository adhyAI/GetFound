import { describe, it, expect } from "vitest";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { ConfigSchema } from "../src/config/schema.js";
import { openMemoryDb, migrate, hasColumn, hasTable, schemaVersion } from "../src/db/db.js";
import { SCHEMA_SQL } from "../src/db/schema.js";
import { upsertPrompts } from "../src/prompts/store.js";
import { runAll, storeExecution, planJobs, jobBudget, STOP_AFTER } from "../src/engines/run.js";
import type { EngineResult, RunJob } from "../src/engines/types.js";
import { mergeSelectors, classifyCapture } from "../src/engines/browser/driver.js";
import { judgeRow } from "../src/engines/doctor.js";
import { emptyCounts, readRunRecords, runHealth } from "../src/logs.js";
import { loadRuns } from "../src/metrics/query.js";

const cfg = ConfigSchema.parse({
  category: "project management software for agencies",
  brand: { name: "Acme PM", aliases: ["Acme"], domains: ["acmepm.com"] },
  competitors: [{ name: "Asana", domains: ["asana.com"] }],
  topics: [{ id: "t", name: "T", attributes: [] }],
  personas: [{ id: "cto", name: "CTO", description: "I am a CTO." }],
  engines: ["chatgpt", "perplexity"],
});

const res = (status: EngineResult["status"], extra: Partial<EngineResult> = {}): EngineResult => ({ answerText: status === "ok" ? "Try Acme PM or Asana." : "", citations: [], fanouts: [], status, error: status === "ok" ? undefined : status, ...extra });

function dbWithPrompts(n: number) {
  const db = openMemoryDb();
  upsertPrompts(db, Array.from({ length: n }, (_, i) => ({ text: `best pm tool number ${i}?`, topicId: "t", type: "discovery" as const, intent: "commercial" as const, tags: [] })));
  return db;
}

/** A sequence driver: answers in order, one list per engine. */
function scripted(seq: Record<string, (EngineResult | Error)[]>) {
  const calls: Record<string, number> = {};
  return {
    calls,
    ask: async (job: RunJob) => {
      const i = (calls[job.engine] = (calls[job.engine] ?? 0) + 1) - 1;
      const r = seq[job.engine]?.[i] ?? res("ok");
      if (r instanceof Error) throw r;
      return r;
    },
  };
}

const statuses = (db: ReturnType<typeof openMemoryDb>, engine: string) => (db.prepare(`SELECT status FROM executions WHERE engine = ? ORDER BY id`).all(engine) as { status: string }[]).map((r) => r.status);

describe("migrations", () => {
  it("brings a v0.2 database up to date and backfills analysis_status", () => {
    const { DatabaseSync } = (process as any).getBuiltinModule("node:sqlite");
    const db = new DatabaseSync(":memory:");
    // v0.2 shape: no schema_version table, no truncated / analysis_status columns.
    const old = SCHEMA_SQL.replace(/\n\s*truncated INTEGER[^\n]*/, "").replace(/\n\s*analysis_status TEXT[^\n]*/, "").replace(/CREATE TABLE IF NOT EXISTS schema_version[\s\S]*?\);\n/, "").replace(/-- Gap finder[\s\S]*?ix_evidence_source[^\n]*\n/, "");
    db.exec(old);
    expect(hasColumn(db, "executions", "truncated")).toBe(false);
    db.prepare(`INSERT INTO prompts (id, topic_id, text, type, intent) VALUES ('p1','t','x','discovery','commercial')`).run();
    db.prepare(`INSERT INTO executions (prompt_id, engine, run_date, driver, status) VALUES ('p1','chatgpt','2026-12-01','cdp','ok')`).run();
    db.prepare(`INSERT INTO executions (prompt_id, engine, run_date, driver, status) VALUES ('p1','perplexity','2026-12-01','cdp','ok')`).run();
    db.prepare(`INSERT INTO claims (execution_id, brand, text, polarity) VALUES (1, 'Acme PM', 'good', 'positive')`).run();
    migrate(db);
    expect(hasColumn(db, "executions", "truncated")).toBe(true);
    expect(hasColumn(db, "executions", "analysis_status")).toBe(true);
    expect(schemaVersion(db)).toBe(3);
    expect(hasTable(db, "gtm_evidence")).toBe(true);
    const rows = db.prepare(`SELECT id, truncated, analysis_status FROM executions ORDER BY id`).all() as any[];
    expect(rows[0]).toMatchObject({ truncated: 0, analysis_status: "full" });
    expect(rows[1]).toMatchObject({ truncated: 0, analysis_status: "pending" });
    migrate(db); // idempotent
    expect(schemaVersion(db)).toBe(3);
  });
});

describe("storeExecution", () => {
  it("never replaces an ok row with a non-ok row, but does replace non-ok with ok", () => {
    const db = dbWithPrompts(1);
    const job = planJobs(db, cfg, { personas: false, engines: ["chatgpt"] }).jobs[0];
    storeExecution(db, job, "custom", res("ok"), 10);
    storeExecution(db, job, "custom", res("blocked"), 10);
    expect(statuses(db, "chatgpt")).toEqual(["ok"]);
    const job2 = { ...job, engine: "perplexity" as const };
    storeExecution(db, job2, "custom", res("selector_miss"), 10);
    storeExecution(db, job2, "custom", res("ok", { truncated: true }), 10);
    const row = db.prepare(`SELECT status, truncated FROM executions WHERE engine = 'perplexity'`).get() as any;
    expect(row).toMatchObject({ status: "ok", truncated: 1 });
  });

  it("truncated answers are excluded from metrics unless asked for", () => {
    const db = dbWithPrompts(1);
    const job = planJobs(db, cfg, { personas: false, engines: ["chatgpt"] }).jobs[0];
    storeExecution(db, job, "custom", res("ok", { truncated: true }), 10);
    expect(loadRuns(db, {})).toHaveLength(0);
    expect(loadRuns(db, { includeTruncated: true })).toHaveLength(1);
  });
});

describe("runAll status semantics", () => {
  it("--no-personas plans baseline rows only", () => {
    const db = dbWithPrompts(2);
    expect(planJobs(db, cfg, {}).jobs).toHaveLength(2 * 2 * 2);
    expect(planJobs(db, cfg, { personas: false }).jobs).toHaveLength(2 * 2);
  });

  it("stops an engine after two consecutive blocked and marks the rest blocked; the other engine keeps going", async () => {
    const db = dbWithPrompts(5);
    const s = scripted({ chatgpt: [res("ok"), res("blocked"), res("blocked"), res("ok"), res("ok")] });
    const events: string[] = [];
    const out = await runAll(db, cfg, { ask: s.ask, personas: false, llm: false, noRunLog: true, onEvent: (e) => e.type === "engine-blocked" && events.push(`${e.engine}:${e.remaining}`) });
    expect(s.calls.chatgpt).toBe(3);
    expect(statuses(db, "chatgpt")).toEqual(["ok", "blocked", "blocked", "blocked", "blocked"]);
    expect(statuses(db, "perplexity")).toEqual(["ok", "ok", "ok", "ok", "ok"]);
    expect(events).toEqual(["chatgpt:2"]);
    expect(out.counts.blocked).toBe(4);
    expect(out.exitCode).toBe(2);
  });

  it("stops after three consecutive selector misses, not two", async () => {
    const db = dbWithPrompts(5);
    const s = scripted({ chatgpt: [res("selector_miss"), res("selector_miss"), res("ok"), res("selector_miss"), res("selector_miss")] });
    await runAll(db, cfg, { ask: s.ask, personas: false, llm: false, noRunLog: true, engines: ["chatgpt"] });
    expect(s.calls.chatgpt).toBe(5);
    expect(STOP_AFTER.selector_miss).toBe(3);
    const db2 = dbWithPrompts(5);
    const s2 = scripted({ chatgpt: [res("selector_miss"), res("selector_miss"), res("selector_miss")] });
    await runAll(db2, cfg, { ask: s2.ask, personas: false, llm: false, noRunLog: true, engines: ["chatgpt"] });
    expect(s2.calls.chatgpt).toBe(3);
    expect(statuses(db2, "chatgpt")).toEqual(Array(5).fill("selector_miss"));
  });

  it("empty answers reset the blocked counter and are not failures", async () => {
    const db = dbWithPrompts(4);
    const s = scripted({ chatgpt: [res("blocked"), res("empty"), res("blocked"), res("empty")] });
    const out = await runAll(db, cfg, { ask: s.ask, personas: false, llm: false, noRunLog: true, engines: ["chatgpt"] });
    expect(s.calls.chatgpt).toBe(4);
    expect(out.counts).toEqual({ ...emptyCounts(), blocked: 2, empty: 2 });
    const clean = await runAll(dbWithPrompts(2), cfg, { ask: scripted({ chatgpt: [res("empty"), res("empty")] }).ask, personas: false, llm: false, noRunLog: true, engines: ["chatgpt"] });
    expect(clean.exitCode).toBe(0);
    expect(clean.failed).toBe(0);
  });

  it("a driver exception becomes an error row and the run continues", async () => {
    const db = dbWithPrompts(3);
    const s = scripted({ chatgpt: [res("ok"), new TypeError("page.goto: Target closed"), res("ok")] });
    const out = await runAll(db, cfg, { ask: s.ask, personas: false, llm: false, noRunLog: true, engines: ["chatgpt"] });
    expect(statuses(db, "chatgpt")).toEqual(["ok", "error", "ok"]);
    const err = db.prepare(`SELECT error FROM executions WHERE status = 'error'`).get() as any;
    expect(err.error).toBe("TypeError: page.goto: Target closed");
    expect(out.exitCode).toBe(2);
    expect(out.ok).toBe(2);
  });

  it("re-running skips ok rows and retries failed ones without touching the ok ones", async () => {
    const db = dbWithPrompts(2);
    await runAll(db, cfg, { ask: scripted({ chatgpt: [res("ok"), res("error")] }).ask, personas: false, llm: false, noRunLog: true, engines: ["chatgpt"] });
    const s = scripted({ chatgpt: [res("ok")] });
    const out = await runAll(db, cfg, { ask: s.ask, personas: false, llm: false, noRunLog: true, engines: ["chatgpt"] });
    expect(s.calls.chatgpt).toBe(1);
    expect(statuses(db, "chatgpt")).toEqual(["ok", "ok"]);
    expect(out.exitCode).toBe(0);
  });

  it("appends one line per run to .getfound/logs/runs.jsonl and the canary reads it", async () => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), "getfound-"));
    const db = dbWithPrompts(2);
    await runAll(db, cfg, { ask: scripted({ chatgpt: [res("ok"), res("selector_miss")] }).ask, personas: false, llm: false, engines: ["chatgpt"], root });
    const recs = readRunRecords(7, root);
    expect(recs).toHaveLength(1);
    expect(recs[0].byEngine.chatgpt).toEqual({ ...emptyCounts(), ok: 1, selector_miss: 1 });
    const h = runHealth(recs);
    expect(h.ok).toBe(false);
    expect(h.notes[0]).toMatch(/selector_miss/);
    fs.rmSync(root, { recursive: true, force: true });
  });

  it("job budget counts prompts × engines × regions × persona variants and warns above the cap", () => {
    const b = jobBudget(cfg, 60);
    expect(b.jobs).toBe(60 * 2 * 1 * 2);
    expect(b.minutes).toBe(120);
    expect(b.overBudget).toBe(false);
    expect(jobBudget({ ...cfg, browser: { ...cfg.browser, maxDailyMinutes: 60 } }, 60).overBudget).toBe(true);
    expect(jobBudget(cfg, 60, { personas: false }).jobs).toBe(120);
  });
});

describe("selectors", () => {
  it("deep-merges an override per engine and per field", () => {
    const base = { chatgpt: { input: ["a"], submit: ["b"], answer: ["c"], streaming: [], citationLinks: [], fanouts: [], loginWall: [] } } as any;
    const m = mergeSelectors(base, { chatgpt: { answer: ["new"] }, _consentDismiss: ["x"] });
    expect(m.chatgpt.answer).toEqual(["new"]);
    expect(m.chatgpt.input).toEqual(["a"]);
    expect((m as any)._consentDismiss).toEqual(["x"]);
    expect(mergeSelectors(base, "junk")).toBe(base);
    expect(mergeSelectors(base, { chatgpt: { answer: "not-a-list" } }).chatgpt.answer).toEqual(["c"]);
  });

  it("classifies the end of the answer loop", () => {
    const t = 90;
    expect(classifyCapture({ engine: "chatgpt", text: "", matched: false, timedOut: true, grew: false, timeoutSec: t }).status).toBe("selector_miss");
    expect(classifyCapture({ engine: "chatgpt", text: "", matched: true, timedOut: true, grew: false, timeoutSec: t }).status).toBe("empty");
    expect(classifyCapture({ engine: "aio", text: "", matched: false, timedOut: true, grew: false, timeoutSec: t }).status).toBe("empty");
    expect(classifyCapture({ engine: "aio", text: "", matched: true, timedOut: true, grew: false, timeoutSec: t }).status).toBe("selector_miss");
    expect(classifyCapture({ engine: "chatgpt", text: "x", matched: true, timedOut: true, grew: true, timeoutSec: t })).toMatchObject({ status: "ok", truncated: true });
    expect(classifyCapture({ engine: "chatgpt", text: "x", matched: true, timedOut: true, grew: false, timeoutSec: t })).toEqual({ status: "ok" });
    expect(classifyCapture({ engine: "chatgpt", text: "x", matched: true, timedOut: false, grew: true, timeoutSec: t })).toEqual({ status: "ok" });
  });
});

describe("doctor --engines", () => {
  it("fails perplexity without citations, passes chatgpt without, marks --public challenge pages inconclusive", () => {
    expect(judgeRow("perplexity", res("ok", { citations: [] , stage: "done" }), false, 1, false).failed).toBe(true);
    expect(judgeRow("chatgpt", res("ok", { citations: [], stage: "done" }), false, 1, false).failed).toBe(false);
    expect(judgeRow("gemini", res("selector_miss", { stage: "input" }), false, 1, true)).toMatchObject({ failed: true, input: false, overridden: true });
    expect(judgeRow("gemini", res("selector_miss", { stage: "answer" }), false, 1, false)).toMatchObject({ failed: true, input: true, answer: false });
    const pub = judgeRow("chatgpt", res("blocked", { stage: "nav" }), true, 1, false);
    expect(pub).toMatchObject({ inconclusive: true, failed: false, input: null });
    expect(judgeRow("chatgpt", res("ok", { stage: "input" }), true, 1, false)).toMatchObject({ input: true, answer: null, failed: false });
  });
});
