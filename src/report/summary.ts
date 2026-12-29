import type { DB } from "../db/db.js";
import type { Config } from "../config/schema.js";
import { trackedBrands } from "../config/schema.js";
import { daysAgoET, todayET } from "../db/db.js";
import { averagePosition, brandTable, citationCoverage, citationShare, sentimentPositive, shareOfVoice, visibility, visibilityRank, type BrandMetrics } from "../metrics/compute.js";
import { loadClaims, loadRuns, type RunFilter, type RunRow } from "../metrics/query.js";

export interface Headline {
  visibility: number | null;
  shareOfVoice: number | null;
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
}

export function headline(runs: RunRow[], brand: string, brands: string[], claims: { engine: string; polarity: string; brand: string }[]): Headline {
  return {
    visibility: visibility(runs, brand),
    shareOfVoice: shareOfVoice(runs, brand),
    avgPosition: averagePosition(runs, brand),
    citationShare: citationShare(runs, "owned"),
    citationCoverage: citationCoverage(runs, "owned"),
    sentimentPositive: sentimentPositive(claims.filter((c) => c.brand.toLowerCase() === brand.toLowerCase())),
    rank: visibilityRank(runs, brands, brand),
    runs: runs.length,
    runsWithBrands: runs.filter((r) => r.brands.length).length,
  };
}

export function buildSummary(db: DB, cfg: Config, filter: RunFilter = {}): Summary {
  const to = filter.to ?? todayET();
  const from = filter.from ?? daysAgoET(30);
  const days = Math.max(1, Math.round((Date.parse(to) - Date.parse(from)) / 86400000) + 1);
  const prevTo = daysAgoET(days + (Math.round((Date.parse(todayET()) - Date.parse(to)) / 86400000)));
  const prevFrom = daysAgoET(2 * days - 1 + (Math.round((Date.parse(todayET()) - Date.parse(to)) / 86400000)));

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
    return { engine: e, visibility: visibility(rs, brand), shareOfVoice: shareOfVoice(rs, brand), avgPosition: averagePosition(rs, brand), citationShare: citationShare(rs, "owned"), runs: rs.length };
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
  };
}

/** Per-prompt breakdown, used by drill-downs and diagnose. */
export function promptBreakdown(db: DB, cfg: Config, filter: RunFilter): { promptId: string; text: string; topicId: string; type: string; visibility: number | null; runs: number; brandsSeen: string[] }[] {
  const runs = loadRuns(db, filter);
  const by = new Map<string, RunRow[]>();
  for (const r of runs) (by.get(r.promptId) ?? by.set(r.promptId, []).get(r.promptId)!).push(r);
  const texts = new Map((db.prepare(`SELECT id, text FROM prompts`).all() as { id: string; text: string }[]).map((p) => [p.id, p.text]));
  return [...by.entries()]
    .map(([promptId, rs]) => ({
      promptId,
      text: texts.get(promptId) ?? "",
      topicId: rs[0].topicId,
      type: rs[0].promptType,
      visibility: visibility(rs, cfg.brand.name),
      runs: rs.length,
      brandsSeen: [...new Set(rs.flatMap((r) => r.brands))].slice(0, 8),
    }))
    .sort((a, b) => (a.visibility ?? -1) - (b.visibility ?? -1));
}
