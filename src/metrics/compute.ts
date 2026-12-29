/**
 * Metric formulas, replicated from Profound's public documentation
 * (docs.tryprofound.com/cookbook/metrics/how-metrics-are-calculated):
 *
 *  - Every metric is computed PER ENGINE first, then averaged across engines with equal weight.
 *    Pooling runs across engines before dividing is explicitly "wrong".
 *  - Visibility   = runs mentioning your brand / runs mentioning ANY brand   (runs with no brand excluded)
 *  - Share of voice = mentions of your brand / mentions of all brands (each brand counts once per run)
 *  - Average position = sum of your positions / runs mentioning you; first brand = 1; averaged only over
 *    engines where you appeared.
 *  - Citation share = citations of your domains / all citations
 *  - Sentiment = 100 * positive claims / all claims (positive + negative = 100)
 */

export interface RunFacts {
  engine: string;
  /** brands mentioned in this run, in order (position = index + 1) */
  brands: string[];
  /** citation categories per citation in this run */
  citationCategories: string[];
}

export interface BrandMetrics {
  brand: string;
  visibility: number | null;
  shareOfVoice: number | null;
  avgPosition: number | null;
  runs: number; // runs mentioning the brand (pooled, informational)
}

export function mean(xs: number[]): number | null {
  const v = xs.filter((x) => Number.isFinite(x));
  return v.length ? v.reduce((a, b) => a + b, 0) / v.length : null;
}

function groupByEngine(runs: RunFacts[]): Map<string, RunFacts[]> {
  const m = new Map<string, RunFacts[]>();
  for (const r of runs) (m.get(r.engine) ?? m.set(r.engine, []).get(r.engine)!).push(r);
  return m;
}

export function visibility(runs: RunFacts[], brand: string): number | null {
  const per: number[] = [];
  for (const [, rs] of groupByEngine(runs)) {
    const withAny = rs.filter((r) => r.brands.length > 0);
    if (!withAny.length) continue; // engine had no brand mentions in period → excluded from the average
    per.push(withAny.filter((r) => has(r, brand)).length / withAny.length);
  }
  return mean(per);
}

export function shareOfVoice(runs: RunFacts[], brand: string): number | null {
  const per: number[] = [];
  for (const [, rs] of groupByEngine(runs)) {
    const total = rs.reduce((a, r) => a + new Set(r.brands.map(lc)).size, 0);
    if (!total) continue;
    per.push(rs.filter((r) => has(r, brand)).length / total);
  }
  return mean(per);
}

export function averagePosition(runs: RunFacts[], brand: string): number | null {
  const per: number[] = [];
  for (const [, rs] of groupByEngine(runs)) {
    const mine = rs.filter((r) => has(r, brand));
    if (!mine.length) continue;
    per.push(mine.reduce((a, r) => a + (r.brands.findIndex((b) => lc(b) === lc(brand)) + 1), 0) / mine.length);
  }
  return mean(per);
}

export function citationShare(runs: RunFacts[], category = "owned"): number | null {
  const per: number[] = [];
  for (const [, rs] of groupByEngine(runs)) {
    const all = rs.reduce((a, r) => a + r.citationCategories.length, 0);
    if (!all) continue;
    per.push(rs.reduce((a, r) => a + r.citationCategories.filter((c) => c === category).length, 0) / all);
  }
  return mean(per);
}

/** % of runs that include at least one citation of the given category (Profound "citation coverage"). */
export function citationCoverage(runs: RunFacts[], category = "owned"): number | null {
  const per: number[] = [];
  for (const [, rs] of groupByEngine(runs)) {
    if (!rs.length) continue;
    per.push(rs.filter((r) => r.citationCategories.includes(category)).length / rs.length);
  }
  return mean(per);
}

export function sentimentPositive(claims: { engine: string; polarity: string }[]): number | null {
  const m = new Map<string, { pos: number; all: number }>();
  for (const c of claims) {
    const e = m.get(c.engine) ?? { pos: 0, all: 0 };
    e.all++;
    if (c.polarity === "positive") e.pos++;
    m.set(c.engine, e);
  }
  return mean([...m.values()].filter((e) => e.all).map((e) => (100 * e.pos) / e.all));
}

export function brandTable(runs: RunFacts[], brands: string[]): BrandMetrics[] {
  return brands
    .map((b) => ({
      brand: b,
      visibility: visibility(runs, b),
      shareOfVoice: shareOfVoice(runs, b),
      avgPosition: averagePosition(runs, b),
      runs: runs.filter((r) => has(r, b)).length,
    }))
    .sort((a, b) => (b.visibility ?? -1) - (a.visibility ?? -1));
}

/** 1-based rank of `brand` by visibility among `brands`; null if the brand never appeared. */
export function visibilityRank(runs: RunFacts[], brands: string[], brand: string): number | null {
  const t = brandTable(runs, brands);
  const i = t.findIndex((r) => lc(r.brand) === lc(brand));
  if (i < 0 || t[i].visibility === null || t[i].visibility === 0) return null;
  return i + 1;
}

const lc = (s: string) => s.toLowerCase();
const has = (r: RunFacts, brand: string) => r.brands.some((b) => lc(b) === lc(brand));
