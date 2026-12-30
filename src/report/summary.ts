import type { DB } from "../db/db.js";
import type { Config } from "../config/schema.js";
import { trackedBrands } from "../config/schema.js";
import { daysAgoET, todayET } from "../db/db.js";
import { averagePosition, brandTable, citationCoverage, citationShare, sentimentPositive, shareOfVoice, visibility, visibilityRank, type BrandMetrics } from "../metrics/compute.js";
import { loadClaims, loadRuns, type RunFilter, type RunRow } from "../metrics/query.js";
import { BASELINE_DAYS, estimate, type Estimate, type Obs } from "../metrics/stats.js";
import type { BaselineInfo } from "./fmt.js";
import { promptTrends, type PromptTrend } from "./trends.js";

export interface Headline {
  visibility: number | null;
  /** prompt-unit estimate with bootstrap interval and MDE (see docs/statistics.md) */
  visibilityEst: Estimate;
  shareOfVoice: number | null;
  /** indicative: per-answer share on answers with a mention, prompt as unit */
  shareOfVoiceEst: Estimate;
  avgPosition: number | null;
  citationShare: number | null;
  citationCoverage: number | null;
  sentimentPositive: number | null;
  rank: number | null;
  runs: number;
  runsWithBrands: number;
}

export interface TopicRow {
  topicId: string;
  name: string;
  visibility: number | null;
  rank: number | null;
  leader: string | null;
  runs: number;
  prompts: number;
}

export interface EngineRow {
  engine: string;
  visibility: number | null;
  visibilityEst: Estimate;
  shareOfVoice: number | null;
  avgPosition: number | null;
  citationShare: number | null;
  runs: number;
}

export interface CitationRow {
  domain: string;
  category: string;
  count: number;
  share: number;
}

export interface Summary {
  brand: string;
  period: { from: string; to: string };
  previous: { from: string; to: string };
  headline: Headline;
  previousHeadline: Headline;
  dailyVisibility: { date: string; value: number | null }[];
  topics: TopicRow[];
  engines: EngineRow[];
  competitors: BrandMetrics[];
  citationsByCategory: { category: string; count: number; share: number }[];
  topDomains: CitationRow[];
  topCompetitorPages: { url: string; count: number }[];
  unmapped: { name: string; seen: number }[];
  sentimentThemes: { theme: string; positive: number; negative: number }[];
  promptCount: number;
  filter: RunFilter;
  /** per configured engine with data: days of data in the whole database; ready when all ≥ 7 */
  baseline: BaselineInfo;
  /** ok answers in the period whose Claude pass is pending or partial */
  pendingAnalysis: number;
  /** ok answers in the period cut off at the timeout (excluded unless includeTruncated) */
  truncated: number;
  /** per-prompt trend lines for the last 7 days of the period vs the 7 before; changed ones first */
  trends: PromptTrend[];
}

/** Visibility observations: one per qualifying answer (names at least one brand). */
export function visibilityObs(runs: RunRow[], brand: string): Obs[] {
  return runs.filter((r) => r.brands.length).map((r) => ({ engine: r.engine, promptId: r.promptId, date: r.runDate, value: r.brands.some((b) => b.toLowerCase() === brand.toLowerCase()) ? 1 : 0 }));
}

/** Share-of-voice observations: our share of the distinct brands in each answer with a mention. */
export function sovObs(runs: RunRow[], brand: string): Obs[] {
  return runs.filter((r) => r.brands.length).map((r) => ({ engine: r.engine, promptId: r.promptId, date: r.runDate, value: (r.brands.some((b) => b.toLowerCase() === brand.toLowerCase()) ? 1 : 0) / new Set(r.brands.map((b) => b.toLowerCase())).size }));
}

export function headline(runs: RunRow[], brand: string, brands: string[], claims: { engine: string; polarity: string; brand: string }[]): Headline {
  return {
    visibility: visibility(runs, brand),
    visibilityEst: estimate(visibilityObs(runs, brand)),
    shareOfVoice: shareOfVoice(runs, brand),
    shareOfVoiceEst: estimate(sovObs(runs, brand)),
    avgPosition: averagePosition(runs, brand),
    citationShare: citationShare(runs, "owned"),
    citationCoverage: citationCoverage(runs, "owned"),
    sentimentPositive: sentimentPositive(claims.filter((c) => c.brand.toLowerCase() === brand.toLowerCase())),
    rank: visibilityRank(runs, brands, brand),
    runs: runs.length,
    runsWithBrands: runs.filter((r) => r.brands.length).length,
  };
}

/** Days of data per configured engine over the whole database (only engines with ≥ 1 ok row count). */
export function baselineInfo(db: DB, cfg: Config): BaselineInfo {
  const rows = db.prepare(`SELECT engine, COUNT(DISTINCT run_date) AS days FROM executions WHERE status = 'ok' AND truncated = 0 GROUP BY engine`).all() as { engine: string; days: number }[];
  const engines = rows.filter((r) => (cfg.engines as string[]).includes(r.engine)).sort((a, b) => a.engine.localeCompare(b.engine));
  return { ready: engines.length > 0 && engines.every((e) => e.days >= BASELINE_DAYS), engines };
}

export function buildSummary(db: DB, cfg: Config, filter: RunFilter = {}): Summary {
  const to = filter.to ?? todayET();
  const from = filter.from ?? daysAgoET(30);
  const days = Math.max(1, Math.round((Date.parse(to) - Date.parse(from)) / 86400000) + 1);
  const offset = Math.round((Date.parse(todayET()) - Date.parse(to)) / 86400000);
  const prevTo = daysAgoET(days + offset);
  const prevFrom = daysAgoET(2 * days - 1 + offset);

  const f = { ...filter, from, to };
  const runs = loadRuns(db, f);
  const prevRuns = loadRuns(db, { ...filter, from: prevFrom, to: prevTo });
  const claims = loadClaims(db, f);
  const prevClaims = loadClaims(db, { ...filter, from: prevFrom, to: prevTo });
  const brand = cfg.brand.name;
  const brands = trackedBrands(cfg).map((b) => b.name);

  // daily visibility series
  const byDay = new Map<string, RunRow[]>();
  for (const r of runs) (byDay.get(r.runDate) ?? byDay.set(r.runDate, []).get(r.runDate)!).push(r);
  const dailyVisibility = [...byDay.keys()].sort().map((date) => ({ date, value: visibility(byDay.get(date)!, brand) }));

  const topics: TopicRow[] = cfg.topics
    .map((t) => {
      const rs = runs.filter((r) => r.topicId === t.id);
      const table = brandTable(rs, brands);
      return { topicId: t.id, name: t.name, visibility: visibility(rs, brand), rank: visibilityRank(rs, brands, brand), leader: table[0]?.visibility ? table[0].brand : null, runs: rs.length, prompts: new Set(rs.map((r) => r.promptId)).size };
    })
    .sort((a, b) => (b.visibility ?? -1) - (a.visibility ?? -1));

  const engines: EngineRow[] = [...new Set(runs.map((r) => r.engine))].sort().map((e) => {
    const rs = runs.filter((r) => r.engine === e);
    return { engine: e, visibility: visibility(rs, brand), visibilityEst: estimate(visibilityObs(rs, brand)), shareOfVoice: shareOfVoice(rs, brand), avgPosition: averagePosition(rs, brand), citationShare: citationShare(rs, "owned"), runs: rs.length };
  });

  const allCits = runs.flatMap((r) => r.citations);
  const catCount = new Map<string, number>();
  const domCount = new Map<string, { category: string; count: number }>();
  const compPages = new Map<string, number>();
  for (const c of allCits) {
    catCount.set(c.category, (catCount.get(c.category) ?? 0) + 1);
    const d = domCount.get(c.domain) ?? { category: c.category, count: 0 };
    d.count++;
    domCount.set(c.domain, d);
    if (c.category === "competition") compPages.set(c.url, (compPages.get(c.url) ?? 0) + 1);
  }
  const total = allCits.length || 1;
  const citationsByCategory = [...catCount.entries()].map(([category, count]) => ({ category, count, share: count / total })).sort((a, b) => b.count - a.count);
  const topDomains = [...domCount.entries()].map(([domain, v]) => ({ domain, category: v.category, count: v.count, share: v.count / total })).sort((a, b) => b.count - a.count).slice(0, 15);
  const topCompetitorPages = [...compPages.entries()].map(([url, count]) => ({ url, count })).sort((a, b) => b.count - a.count).slice(0, 10);

  const unmapped = (db.prepare(`SELECT name, seen FROM unmapped_brands ORDER BY seen DESC LIMIT 15`).all() as { name: string; seen: number }[]).filter((u) => !brands.some((b) => b.toLowerCase() === u.name.toLowerCase()));

  const themes = new Map<string, { positive: number; negative: number }>();
  for (const c of claims.filter((c) => c.brand.toLowerCase() === brand.toLowerCase())) {
    const t = themes.get(c.theme || "general") ?? { positive: 0, negative: 0 };
    t[c.polarity as "positive" | "negative"]++;
    themes.set(c.theme || "general", t);
  }
  const sentimentThemes = [...themes.entries()].map(([theme, v]) => ({ theme, ...v })).sort((a, b) => b.positive + b.negative - (a.positive + a.negative)).slice(0, 10);

  const promptCount = (db.prepare(`SELECT COUNT(*) AS n FROM prompts WHERE active = 1`).get() as { n: number }).n;
  const pendingAnalysis = (db.prepare(`SELECT COUNT(*) AS n FROM executions WHERE status = 'ok' AND analysis_status <> 'full' AND run_date BETWEEN ? AND ?`).get(from, to) as { n: number }).n;
  const truncated = (db.prepare(`SELECT COUNT(*) AS n FROM executions WHERE status = 'ok' AND truncated = 1 AND run_date BETWEEN ? AND ?`).get(from, to) as { n: number }).n;

  // Trend lines: the last 7 days of the period against the 7 before it, over the whole history.
  const weekFrom = daysAgoET(6 + offset);
  const weekBeforeTo = daysAgoET(7 + offset);
  const weekBeforeFrom = daysAgoET(13 + offset);
  const history = loadRuns(db, { ...filter, from: undefined, to });
  const texts = new Map((db.prepare(`SELECT id, text FROM prompts`).all() as { id: string; text: string }[]).map((p) => [p.id, p.text]));
  const trends = promptTrends(
    history,
    history.filter((r) => r.runDate >= weekFrom && r.runDate <= to),
    history.filter((r) => r.runDate >= weekBeforeFrom && r.runDate <= weekBeforeTo),
    brand,
    brands.filter((b) => b.toLowerCase() !== brand.toLowerCase()),
    texts,
  );

  return {
    brand,
    period: { from, to },
    previous: { from: prevFrom, to: prevTo },
    headline: headline(runs, brand, brands, claims),
    previousHeadline: headline(prevRuns, brand, brands, prevClaims),
    dailyVisibility,
    topics,
    engines,
    competitors: brandTable(runs, brands),
    citationsByCategory,
    topDomains,
    topCompetitorPages,
    unmapped,
    sentimentThemes,
    promptCount,
    filter: f,
    baseline: baselineInfo(db, cfg),
    pendingAnalysis,
    truncated,
    trends,
  };
}

/** Per-prompt breakdown with first/last-seen dates, used by drill-downs and diagnose. */
export function promptBreakdown(db: DB, cfg: Config, filter: RunFilter): { promptId: string; text: string; topicId: string; type: string; visibility: number | null; runs: number; brandsSeen: string[]; firstSeen: string | null; lastSeen: string | null }[] {
  const runs = loadRuns(db, filter);
  const by = new Map<string, RunRow[]>();
  for (const r of runs) (by.get(r.promptId) ?? by.set(r.promptId, []).get(r.promptId)!).push(r);
  const texts = new Map((db.prepare(`SELECT id, text FROM prompts`).all() as { id: string; text: string }[]).map((p) => [p.id, p.text]));
  const brand = cfg.brand.name.toLowerCase();
  return [...by.entries()]
    .map(([promptId, rs]) => {
      const named = rs.filter((r) => r.brands.some((b) => b.toLowerCase() === brand)).map((r) => r.runDate).sort();
      return {
        promptId,
        text: texts.get(promptId) ?? "",
        topicId: rs[0].topicId,
        type: rs[0].promptType,
        visibility: visibility(rs, cfg.brand.name),
        runs: rs.length,
        brandsSeen: [...new Set(rs.flatMap((r) => r.brands))].slice(0, 8),
        firstSeen: named[0] ?? null,
        lastSeen: named.at(-1) ?? null,
      };
    })
    .sort((a, b) => (a.visibility ?? -1) - (b.visibility ?? -1));
}
