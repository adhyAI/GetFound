/**
 * Google search suggestions: proof that people type a phrase, with no count and no date. Weak on
 * its own, useful for naming problems the way searchers do. Same endpoint gtm-question-map uses.
 */
import { nugget, SUGGEST_MODIFIERS } from "../seeds.js";
import { evidenceId, rivalIn, type CollectorResult, type Evidence } from "../types.js";
import { finish, isBlocked, parseJson, type CollectorOptions } from "./http.js";

export async function collectSuggest(o: CollectorOptions): Promise<CollectorResult> {
  const items: Evidence[] = [];
  const seen = new Set<string>();
  let queries = 0,
    blocked = 0;
  const errors: string[] = [];
  const bases = [...new Set([o.seeds.core, ...o.seeds.rivals, ...o.seeds.jobs.map((j) => nugget(j)).filter(Boolean)])];
  outer: for (const base of bases) {
    for (const mod of SUGGEST_MODIFIERS) {
      if (queries >= o.maxQueries || items.length >= o.max) break outer;
      const q = `${base} ${mod}`;
      const r = await o.get(`https://suggestqueries.google.com/complete/search?client=firefox&gl=us&hl=en&q=${encodeURIComponent(q)}`);
      queries++;
      if (isBlocked(r.status)) {
        blocked++;
        continue;
      }
      const data = r.status === 200 ? parseJson<[string, string[]]>(r.body) : null;
      if (!data || !Array.isArray(data[1])) {
        errors.push(`HTTP ${r.status} for "${q}"`);
        continue;
      }
      for (const s of data[1]) {
        const text = s.trim();
        if (text.length < 8 || text.toLowerCase() === q.toLowerCase()) continue;
        const url = `https://www.google.com/search?q=${encodeURIComponent(text)}`;
        const id = evidenceId("suggest", url, text);
        if (seen.has(id)) continue;
        seen.add(id);
        items.push({ id, source: "suggest", url, text, rival: rivalIn(text, o.seeds.rivals), seed: q });
        if (items.length >= o.max) break;
      }
      await o.sleep(150);
    }
  }
  return finish({ source: "suggest" as const, items, queries }, blocked, errors);
}
