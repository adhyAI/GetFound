/**
 * `getfound weekly`: the one page a builder reads every week, written to .getfound/reports/weekly-<date>.md.
 * Numbers with intervals and the minimum detectable effect, what changed, what awaits analysis,
 * which engines the last runs flagged, the desk, tests read, lessons, and one next action.
 */
import fs from "node:fs";
import path from "node:path";
import type { DB } from "../db/db.js";
import type { Config } from "../config/schema.js";
import { dataDir } from "../config/load.js";
import { daysAgoET, todayET } from "../db/db.js";
import { buildSummary, type Summary } from "./summary.js";
import { analysisNote, baselineNote, delta, interval, mde, num, pct } from "./fmt.js";
import { changedThisWeek, renderChanged } from "./trends.js";
import { readRunRecords, runHealth, type RunRecord } from "../logs.js";
import { deskList, lessons, listLog, type DeskArticle, type LogRow } from "../gtm/log.js";

export interface WeeklyInput {
  summary: Summary;
  runs: RunRecord[];
  desk: Omit<DeskArticle, "data">[];
  tests: LogRow[];
  rules: LogRow[];
  today: string;
}

export function collectWeekly(db: DB, cfg: Config, opts: { root?: string; today?: string } = {}): WeeklyInput {
  const today = opts.today ?? todayET();
  return {
    summary: buildSummary(db, cfg, { from: daysAgoET(6), to: today }),
    runs: readRunRecords(7, opts.root),
    desk: deskList(db),
    tests: listLog(db, "tests", { since: daysAgoET(7), limit: 20 }),
    rules: lessons(db, "rule"),
    today,
  };
}

/** The single next action, by priority: capture broken → baseline → lost prompts → approved articles → new competitor → the top losing prompt. */
export function nextAction(w: WeeklyInput): string {
  const s = w.summary;
  const health = runHealth(w.runs);
  if (!health.ok) return `Fix capture first: ${health.notes[0]}`;
  if (!s.headline.runs) return "No answers this week. Run `getfound run` (or `getfound schedule --install`) and come back in 7 days.";
  const bn = baselineNote(s.baseline);
  if (bn) return `Keep the daily runs going; ${bn.replace(/^No baseline yet: /, "").replace(/ Treat every number as provisional\.$/, "")}. Do not change strategy on this week's numbers.`;
  const changed = changedThisWeek(s.trends);
  const lost = changed.find((t) => t.change === "lost");
  if (lost) return `Find out why "${lost.text.slice(0, 70)}" stopped naming ${s.brand} on ${lost.changedOn.join(", ")}: run \`getfound diagnose\`, then \`getfound page-check\` on the page that should answer it.`;
  const approved = w.desk.filter((d) => d.status === "approved");
  if (approved.length) return `Publish the ${approved.length} approved article${approved.length > 1 ? "s" : ""} (${approved.map((a) => a.id).join(", ")}) with the gtm-publish-index skill, then log the tracked links.`;
  const rival = changed.find((t) => t.change === "competitor");
  if (rival) return `${rival.newCompetitors.join(", ")} now appears for "${rival.text.slice(0, 70)}" where ${s.brand} does not; study the pages AI cites for it (\`getfound citations\`) and brief one article.`;
  if (s.pendingAnalysis) return `Run \`getfound reanalyze --incomplete\`: ${s.pendingAnalysis} answers still await Claude analysis, so brand discovery and sentiment are incomplete.`;
  const review = w.desk.filter((d) => d.status === "review");
  if (review.length) return `${review.length} article${review.length > 1 ? "s" : ""} wait on the desk: \`getfound desk list\`, read them, approve or send back.`;
  return "Pick the lowest-visibility commercial prompt (`getfound prompts-report --intent commercial`) and brief one page that answers it better than what AI cites today.";
}

export function renderWeekly(w: WeeklyInput): string {
  const s = w.summary,
    h = s.headline,
    p = s.previousHeadline;
  const L: string[] = [];
  L.push(`# Weekly — ${s.brand} — ${w.today}`);
  L.push(`_${s.period.from} → ${s.period.to} vs ${s.previous.from} → ${s.previous.to}_ · ${h.runs} answers · ${s.promptCount} prompts · engines: ${s.engines.map((e) => e.engine).join(", ") || "—"}`);
  const bn = baselineNote(s.baseline);
  if (bn) L.push(`\n> **${bn}**`);
  L.push("");
  L.push("## Next action");
  L.push(nextAction(w));
  L.push("");
  L.push("## Numbers");
  L.push("| Metric | This week | vs last week |");
  L.push("|---|---|---|");
  const d = (a: number | null, b: number | null, pc = true, lower = false) => delta(a, b, { pct: pc, lowerIsBetter: lower }).text;
  L.push(`| Visibility | **${interval(h.visibilityEst)}** | ${d(h.visibility, p.visibility)} |`);
  if (h.visibilityEst.mde !== null) L.push(`| | _${mde(h.visibilityEst)}_ | |`);
  L.push(`| Rank | ${h.rank ? `#${h.rank} of ${s.competitors.length}` : "—"} | |`);
  L.push(`| Share of voice | ${pct(h.shareOfVoice)} | ${d(h.shareOfVoice, p.shareOfVoice)} |`);
  L.push(`| Average position | ${num(h.avgPosition)} | ${d(h.avgPosition, p.avgPosition, false, true)} |`);
  L.push(`| Owned citation share | ${pct(h.citationShare)} | ${d(h.citationShare, p.citationShare)} |`);
  for (const e of s.engines) L.push(`| ${e.engine} | ${interval(e.visibilityEst)} | |`);
  const an = analysisNote(s.pendingAnalysis, s.truncated);
  if (an) L.push(`\n_${an}_`);
  L.push("");
  L.push("## Changed this week");
  const changed = renderChanged(s.trends, s.brand);
  if (changed.length) for (const c of changed) L.push(`- ${c}`);
  else L.push("_No prompt changed state on any engine._");
  L.push("");
  L.push("## Capture");
  const health = runHealth(w.runs);
  if (!w.runs.length) L.push("_No runs recorded in .getfound/logs/runs.jsonl yet._");
  else {
    L.push(`${w.runs.length} run${w.runs.length > 1 ? "s" : ""} in the log; last: ${w.runs.at(-1)!.date} — ${Object.entries(w.runs.at(-1)!.counts).filter(([, n]) => n).map(([k, n]) => `${n} ${k}`).join(", ")}`);
    if (health.ok) L.push("No selector misses, no blocked engines.");
    else for (const n of health.notes) L.push(`- ⚠ ${n}`);
  }
  L.push("");
  L.push("## Desk");
  if (!w.desk.length) L.push("_Empty._");
  else {
    const by = (st: string) => w.desk.filter((x) => x.status === st);
    L.push(`${by("review").length} in review · ${by("approved").length} approved · ${by("changes").length} sent back · ${by("published").length} published`);
    for (const a of w.desk.filter((x) => x.status === "review" || x.status === "approved").slice(0, 8)) L.push(`- ${a.status}: ${a.title} (${a.id})`);
  }
  L.push("");
  L.push("## Tests read this week");
  if (!w.tests.length) L.push("_None logged. One test decided, one started, one lesson written: that is the week._");
  else for (const t of w.tests) L.push(`- ${String(t.data.bet ?? "")} → ${String(t.data.verdict ?? "")}${t.data.lesson ? ` — ${String(t.data.lesson)}` : ""}`);
  L.push("");
  L.push("## Rules we follow");
  if (!w.rules.length) L.push("_No rules yet. A hint becomes a rule after it holds twice._");
  else for (const r of w.rules.slice(0, 10)) L.push(`- ${String(r.data.text)}`);
  L.push("");
  L.push("---");
  L.push("_Intervals are 95% bootstrap-over-days with the prompt as the unit; a move is real only if it beats the minimum detectable effect, holds on the next reading and shows on more than one engine (docs/statistics.md). Generated by GetFound._");
  return L.join("\n");
}

export function writeWeekly(db: DB, cfg: Config, opts: { root?: string; today?: string } = {}): { markdown: string; path: string; input: WeeklyInput } {
  const input = collectWeekly(db, cfg, opts);
  const markdown = renderWeekly(input);
  const dir = path.join(dataDir(opts.root), "reports");
  fs.mkdirSync(dir, { recursive: true });
  const file = path.join(dir, `weekly-${input.today}.md`);
  fs.writeFileSync(file, markdown);
  return { markdown, path: file, input };
}

// ---------- LESSONS.md export ----------
export const LESSONS_INCLUDE = "@.getfound/LESSONS.md";
export const LESSONS_MAX_LINES = 40;

/** Rules and retired lessons as a short Markdown file Claude reads through CLAUDE.md. */
export function renderLessons(rules: LogRow[], retired: LogRow[], brand: string): string {
  const L: string[] = [`# Lessons for ${brand} (from the growth log; \`getfound lessons --export\` rewrites this)`, ""];
  const line = (r: LogRow) => `- ${String(r.data.text).replace(/\s+/g, " ").trim()}${r.data.audience ? ` (${String(r.data.audience)})` : ""}`;
  if (rules.length) {
    L.push("## Rules (follow these)");
    for (const r of rules) L.push(line(r));
    L.push("");
  }
  if (retired.length) {
    L.push("## Retired (stopped working; do not retry without new evidence)");
    for (const r of retired) L.push(line(r));
  }
  if (!rules.length && !retired.length) L.push("_No rules yet. Hints live in the log (`getfound lessons --kind hint`); a hint becomes a rule after it holds twice._");
  const out = L.filter((l, i, a) => !(l === "" && a[i - 1] === ""));
  return (out.length > LESSONS_MAX_LINES ? [...out.slice(0, LESSONS_MAX_LINES - 1), `_… ${out.length - LESSONS_MAX_LINES + 1} more lines; see \`getfound lessons\`._`] : out).join("\n") + "\n";
}

export function exportLessons(db: DB, cfg: Config, root?: string): string {
  const file = path.join(dataDir(root), "LESSONS.md");
  fs.writeFileSync(file, renderLessons(lessons(db, "rule"), lessons(db, "retired"), cfg.brand.name));
  return file;
}

/**
 * Make sure the project's CLAUDE.md includes .getfound/LESSONS.md (once). Creates the file when
 * missing. Returns what happened so init can announce it.
 */
export function ensureLessonsInclude(root: string): "created" | "appended" | "present" {
  const claudeMd = path.join(root, "CLAUDE.md");
  const lessonsFile = path.join(root, ".getfound", "LESSONS.md");
  if (!fs.existsSync(lessonsFile)) {
    fs.mkdirSync(path.dirname(lessonsFile), { recursive: true });
    fs.writeFileSync(lessonsFile, "# Lessons\n\n_Empty until `getfound lessons --export` runs._\n");
  }
  if (!fs.existsSync(claudeMd)) {
    fs.writeFileSync(claudeMd, `# Project notes for Claude\n\nGrowth lessons GetFound has recorded for this product (rules to follow, retired tactics):\n${LESSONS_INCLUDE}\n`);
    return "created";
  }
  const cur = fs.readFileSync(claudeMd, "utf8");
  if (cur.split(/\r?\n/).some((l) => l.trim() === LESSONS_INCLUDE)) return "present";
  fs.appendFileSync(claudeMd, `${cur.endsWith("\n") ? "" : "\n"}\n${LESSONS_INCLUDE}\n`);
  return "appended";
}
