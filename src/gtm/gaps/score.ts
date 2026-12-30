/**
 * Pure scoring. Every part is printed so the person can disagree with one part.
 *
 *   evidence   1 - 1/(1 + n/10)          log-ish: 5 items → 0.33, 10 → 0.5, 30 → 0.75, 90 → 0.9
 *   spread     distinct sources ÷ sources that returned ok   (a blocked source cannot punish a gap)
 *   recency    dated items within 90 days ÷ dated items      (undated excluded and counted)
 *   rivalBlame items naming a rival ÷ items
 *   fit        Claude's 1–5 ÷ 5, judged only from the product card
 *   total      0.30·evidence + 0.20·spread + 0.15·recency + 0.10·rivalBlame + 0.25·fit
 *
 * Fewer than MIN_EVIDENCE items: thin, shown, never ranked.
 */
import { MIN_EVIDENCE, type Evidence, type Gap, type GapScore, type ProblemCluster } from "./types.js";

export const WEIGHTS = { evidence: 0.3, spread: 0.2, recency: 0.15, rivalBlame: 0.1, fit: 0.25 } as const;
export const RECENT_DAYS = 90;

export function scoreCluster(c: ProblemCluster, byId: Map<string, Evidence>, okSources: number, today: string): GapScore {
  const items = c.quoteIds.map((id) => byId.get(id)).filter((e): e is Evidence => !!e);
  const n = items.length;
  const sources = new Set(items.map((e) => e.source)).size;
  const cutoff = new Date(today);
  cutoff.setUTCDate(cutoff.getUTCDate() - RECENT_DAYS);
  const dated = items.filter((e) => e.date);
  const recent = dated.filter((e) => new Date(e.date!) >= cutoff).length;
  const rivalItems = items.filter((e) => e.rival).length;
  const evidence = n ? 1 - 1 / (1 + n / 10) : 0;
  const spread = okSources > 0 ? Math.min(1, sources / okSources) : 0;
  // No dated item at all: unknown, so neutral rather than zero; the counts say why.
  const recency = dated.length ? recent / dated.length : 0.5;
  const rivalBlame = n ? rivalItems / n : 0;
  const fit = Math.min(5, Math.max(1, c.fit.score)) / 5;
  const total = WEIGHTS.evidence * evidence + WEIGHTS.spread * spread + WEIGHTS.recency * recency + WEIGHTS.rivalBlame * rivalBlame + WEIGHTS.fit * fit;
  return { evidence, spread, recency, rivalBlame, fit, total, n, sources, dated: dated.length, recent, undated: n - dated.length };
}

export function rankGaps(clusters: ProblemCluster[], byId: Map<string, Evidence>, okSources: number, today: string): Gap[] {
  const gaps: Gap[] = clusters.map((c) => {
    const score = scoreCluster(c, byId, okSources, today);
    const thin = score.n < MIN_EVIDENCE;
    return { cluster: c, score: thin ? null : score, thin };
  });
  const ranked = gaps.filter((g) => !g.thin).sort((a, b) => b.score!.total - a.score!.total);
  const thin = gaps.filter((g) => g.thin).sort((a, b) => b.cluster.quoteIds.length - a.cluster.quoteIds.length);
  return [...ranked, ...thin];
}
