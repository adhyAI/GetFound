import { describe, it, expect } from "vitest";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { ConfigSchema } from "../src/config/schema.js";
import { openMemoryDb } from "../src/db/db.js";
import { upsertPrompts } from "../src/prompts/store.js";
import { planJobs, storeExecution } from "../src/engines/run.js";
import { analyzeExecution } from "../src/analyze/pipeline.js";
import { addLog, deskQueue, deskApprove } from "../src/gtm/log.js";
import { collectWeekly, renderWeekly, nextAction, renderLessons, ensureLessonsInclude, LESSONS_INCLUDE } from "../src/report/weekly.js";
import { emptyCounts, type RunRecord } from "../src/logs.js";
import { buildSummary } from "../src/report/summary.js";
import { daysAgoET, todayET } from "../src/db/db.js";

const cfg = ConfigSchema.parse({
  category: "pm software",
  brand: { name: "Acme", domains: ["acme.com"] },
  competitors: [{ name: "Asana", domains: ["asana.com"] }],
  topics: [{ id: "t", name: "T" }],
  engines: ["chatgpt", "perplexity"],
});

/** 6 prompts × 2 engines × N days of ok answers; Acme named on chatgpt for prompts 0–2. */
async function seeded(days: number) {
  const db = openMemoryDb();
  upsertPrompts(db, Array.from({ length: 6 }, (_, i) => ({ text: `best pm tool ${i}?`, topicId: "t", type: "discovery" as const, intent: "commercial" as const, tags: [] })));
  for (let d = days - 1; d >= 0; d--) {
    const date = daysAgoET(d);
    const { jobs } = planJobs(db, cfg, { personas: false, date });
    for (const [i, job] of jobs.entries()) {
      const named = job.engine === "chatgpt" && i % 6 < 3 * 2; // prompts 0–2 on chatgpt
      const id = storeExecution(db, job, "custom", { answerText: named ? "Acme and Asana are good." : "Asana is good.", citations: [], fanouts: [], status: "ok" }, 1);
      await analyzeExecution(db, cfg, id, { llm: false });
    }
  }
  return db;
}

const rec = (date: string, over: Partial<RunRecord["counts"]> = {}): RunRecord => ({ date, startedAt: "", finishedAt: "", durationMs: 0, driver: "cdp", total: 12, skipped: 0, byEngine: { chatgpt: { ...emptyCounts(), ok: 6, ...over } }, counts: { ...emptyCounts(), ok: 6, ...over } });

describe("weekly", () => {
  it("renders the page with baseline note, numbers, capture health and a next action", async () => {
    const db = await seeded(3);
    const root = fs.mkdtempSync(path.join(os.tmpdir(), "gf-weekly-"));
    const w = collectWeekly(db, cfg, { root });
    expect(w.summary.baseline.ready).toBe(false);
    const md = renderWeekly(w);
    expect(md).toContain("# Weekly — Acme");
    expect(md).toMatch(/No baseline yet: chatgpt has 3 days, perplexity has 3 days/);
    expect(md).toContain("## Next action");
    expect(nextAction(w)).toMatch(/Keep the daily runs going/);
    expect(md).toMatch(/\| Visibility \| \*\*\d+% \(/);
    expect(md).toContain("_No runs recorded in .getfound/logs/runs.jsonl yet._");
    fs.rmSync(root, { recursive: true, force: true });
  });

  it("next action priorities: capture → baseline → lost prompt → approved article → desk review → default", async () => {
    const db = await seeded(8);
    const pending = collectWeekly(db, cfg, { root: fs.mkdtempSync(path.join(os.tmpdir(), "gf-w-")) });
    expect(pending.summary.baseline.ready).toBe(true);
    expect(nextAction({ ...pending, runs: [rec(todayET())] })).toMatch(/reanalyze --incomplete/);
    db.prepare(`UPDATE executions SET analysis_status = 'full'`).run();
    const base = { ...collectWeekly(db, cfg, { root: fs.mkdtempSync(path.join(os.tmpdir(), "gf-w-")) }), runs: [rec(todayET())] };
    expect(base.summary.pendingAnalysis).toBe(0);
    expect(nextAction({ ...base, runs: [rec(todayET(), { selector_miss: 2 })] })).toMatch(/^Fix capture first/);
    expect(nextAction(base)).toMatch(/lowest-visibility commercial prompt/);
    deskQueue(db, { id: "a1", title: "Why Acme", reader: "CTO" });
    deskApprove(db, "a1");
    const withDesk = { ...base, desk: [{ id: "a1", status: "approved" as const, title: "Why Acme", reader: "CTO", note: "", url: "", updated_at: "" }] };
    expect(nextAction(withDesk)).toMatch(/Publish the 1 approved article \(a1\)/);
    const inReview = { ...base, desk: [{ ...withDesk.desk[0], status: "review" as const }] };
    expect(nextAction(inReview)).toMatch(/1 article wait on the desk/);
    // a lost prompt beats everything after capture and baseline
    const lostSummary = buildSummary(db, cfg, {});
    lostSummary.trends = [{ promptId: "p", text: "best pm tool 0?", topicId: "t", engines: [], change: "lost", changedOn: ["chatgpt"], newCompetitors: [] }];
    expect(nextAction({ ...withDesk, summary: lostSummary })).toMatch(/stopped naming Acme on chatgpt/);
  });

  it("LESSONS.md export is capped and the CLAUDE.md include is added once", () => {
    const rules = Array.from({ length: 50 }, (_, i) => ({ id: i, tab: "lessons" as const, created_at: "", data: { kind: "rule", text: `rule ${i}` } }));
    const md = renderLessons(rules, [], "Acme");
    expect(md.split("\n").length).toBeLessThanOrEqual(41);
    expect(md).toMatch(/more lines; see `getfound lessons`/);
    expect(renderLessons([], [], "Acme")).toMatch(/No rules yet/);
    const root = fs.mkdtempSync(path.join(os.tmpdir(), "gf-claude-"));
    expect(ensureLessonsInclude(root)).toBe("created");
    expect(fs.readFileSync(path.join(root, "CLAUDE.md"), "utf8")).toContain(LESSONS_INCLUDE);
    expect(fs.existsSync(path.join(root, ".getfound", "LESSONS.md"))).toBe(true);
    expect(ensureLessonsInclude(root)).toBe("present");
    fs.writeFileSync(path.join(root, "CLAUDE.md"), "# mine\nsome rules");
    expect(ensureLessonsInclude(root)).toBe("appended");
    expect(fs.readFileSync(path.join(root, "CLAUDE.md"), "utf8")).toBe(`# mine\nsome rules\n\n${LESSONS_INCLUDE}\n`);
    expect(ensureLessonsInclude(root)).toBe("present");
    fs.rmSync(root, { recursive: true, force: true });
    db_unused();
  });
});

function db_unused() {
  void addLog;
}
