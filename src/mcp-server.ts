/**
 * MCP server so Claude Code (or any MCP client) can read the AEO numbers and drive runs
 * without parsing terminal output. Start: `getfound-mcp` (bin) or `node dist/mcp-server.js`.
 */
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { z } from "zod";
import { loadConfig, configExists } from "./config/load.js";
import { openDb, sinceToDate } from "./db/db.js";
import { buildSummary, promptBreakdown } from "./report/summary.js";
import { renderMarkdown } from "./report/markdown.js";
import { diagnose } from "./report/diagnose.js";
import { recommend } from "./report/recommend.js";
import { listPrompts } from "./prompts/store.js";
import { ingestAnswer, planJobs, runAll } from "./engines/run.js";
import { loadRuns } from "./metrics/query.js";
import { ENGINE_IDS, type EngineId } from "./config/schema.js";

process.removeAllListeners("warning");

const server = new McpServer({ name: "getfound", version: "0.1.0" });
const text = (s: string) => ({ content: [{ type: "text" as const, text: s }] });
const json = (o: unknown) => text(JSON.stringify(o, null, 2));
const ctx = () => {
  if (!configExists()) throw new Error("No getfound.config.yaml in the working directory. Run `getfound init` first.");
  const cfg = loadConfig();
  return { cfg, db: openDb() };
};
const filterShape = { since: z.string().optional().describe("7d | 4w | YYYY-MM-DD; default 30d"), topicId: z.string().optional(), tag: z.string().optional(), engine: z.string().optional(), personaId: z.string().optional(), promptType: z.string().optional() };
const toFilter = (a: any) => ({ from: sinceToDate(a.since, 30), topicId: a.topicId, tag: a.tag, engine: a.engine, personaId: a.personaId, promptType: a.promptType });

server.tool("aeo_summary", "Full AEO dashboard data: visibility, rank, share of voice, average position, citation share/coverage, sentiment, topics, engines, competitors, top cited domains, competitor pages, unmapped brands.", filterShape, async (a) => {
  const { cfg, db } = ctx();
  return json(buildSummary(db, cfg, toFilter(a)));
});
server.tool("aeo_report_markdown", "The dashboard as a Markdown report.", filterShape, async (a) => {
  const { cfg, db } = ctx();
  return text(renderMarkdown(buildSummary(db, cfg, toFilter(a))));
});
server.tool("aeo_prompts_report", "Per-prompt visibility, lowest first, with the brands AI named instead.", filterShape, async (a) => {
  const { cfg, db } = ctx();
  return json(promptBreakdown(db, cfg, toFilter(a)));
});
server.tool("aeo_diagnose", "Six-question visibility-drop diagnosis comparing the last N days with the N before.", { windowDays: z.number().int().min(1).max(60).default(7) }, async (a) => {
  const { cfg, db } = ctx();
  return json(diagnose(db, cfg, { windowDays: a.windowDays }));
});
server.tool("aeo_recommend", "Generate this week's action brief (uses Claude). Writes .getfound/briefs/<date>.md.", { since: z.string().optional() }, async (a) => {
  const { cfg, db } = ctx();
  const r = await recommend(db, cfg, { since: a.since ? sinceToDate(a.since) : undefined });
  return text(r.markdown + (r.path ? `\n\n(saved to ${r.path})` : ""));
});
server.tool("aeo_list_prompts", "List the prompt library.", { topicId: z.string().optional(), type: z.string().optional() }, async (a) => json(listPrompts(ctx().db, { topicId: a.topicId, type: a.type })));
server.tool("aeo_plan_run", "Show how many executions today's run would perform (prompts × engines × regions × personas minus already-done).", { engines: z.array(z.enum(ENGINE_IDS)).optional(), limit: z.number().int().optional() }, async (a) => {
  const { cfg, db } = ctx();
  const { jobs, skipped } = planJobs(db, cfg, { engines: a.engines, limit: a.limit });
  return json({ toRun: jobs.length, skipped, jobs: jobs.slice(0, 200).map((j) => ({ promptId: j.promptId, engine: j.engine, personaId: j.personaId, text: j.promptText })) });
});
server.tool("aeo_run", "Execute today's cycle through the user's Chrome (driver cdp) or APIs (driver api). Long-running: prefer small limits from MCP.", { engines: z.array(z.enum(ENGINE_IDS)).optional(), driver: z.enum(["cdp", "api"]).default("cdp"), limit: z.number().int().optional(), tag: z.string().optional() }, async (a) => {
  const { cfg, db } = ctx();
  const log: string[] = [];
  const r = await runAll(db, cfg, { engines: a.engines, driver: a.driver, limit: a.limit, tag: a.tag, onEvent: (e) => e.type === "done" && log.push(`${e.result.status} ${e.job.engine} ${e.job.promptId}${e.result.error ? " " + e.result.error : ""}`) });
  return text(`ok=${r.ok} failed=${r.failed}\n${log.join("\n")}`);
});
server.tool(
  "aeo_ingest_answer",
  "Store an answer you captured yourself (e.g. with Claude in Chrome): prompt id, engine, full answer text, cited URLs, visible search queries. Runs analysis.",
  { promptId: z.string(), engine: z.enum(ENGINE_IDS), answerText: z.string(), citations: z.array(z.string()).default([]), fanouts: z.array(z.string()).default([]), personaId: z.string().default(""), date: z.string().optional() },
  async (a) => {
    const { cfg, db } = ctx();
    const id = await ingestAnswer(db, cfg, { ...a, engine: a.engine as EngineId, driver: "claude-in-chrome" });
    return text(`stored execution ${id}`);
  },
);
server.tool("aeo_raw_runs", "Raw runs (brands in order, citations) for custom analysis.", { ...filterShape, limit: z.number().int().default(200) }, async (a) => {
  const { cfg, db } = ctx();
  void cfg;
  return json(loadRuns(db, toFilter(a)).slice(-a.limit));
});

const transport = new StdioServerTransport();
await server.connect(transport);
