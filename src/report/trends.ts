/**
 * Per-prompt trend lines: when we were first and last named on each engine, and what changed
 * this week. The headline interval says how much to trust the number; this list says what to do.
 */
import type { RunRow } from "../metrics/query.js";

export interface EngineTrend {
  engine: string;
  firstSeen: string | null;
  lastSeen: string | null;
  /** named in the current window? null = no qualifying answer */
  now: boolean | null;
  /** named in the previous window? */
  before: boolean | null;
}

export interface PromptTrend {
  promptId: string;
  text: string;
  topicId: string;
  engines: EngineTrend[];
  /** gained = absent → named on ≥1 engine · lost = named → absent · competitor = a rival newly appears where we are absent */
  change: "gained" | "lost" | "competitor" | null;
  changedOn: string[];
  newCompetitors: string[];
}

const lc = (s: string) => s.toLowerCase();
const names = (r: RunRow, brand: string) => r.brands.some((b) => lc(b) === lc(brand));

/**
 * @param history every ok run in the database (first/last seen need the whole history)
 * @param now     runs in the current window
 * @param before  runs in the previous window
 */
export function promptTrends(history: RunRow[], now: RunRow[], before: RunRow[], brand: string, competitors: string[], texts: Map<string, string>): PromptTrend[] {
  const ids = [...new Set([...now, ...before].map((r) => r.promptId))];
  const comp = new Set(competitors.map(lc));
  return ids
    .map((id) => {
      const h = history.filter((r) => r.promptId === id);
      const n = now.filter((r) => r.promptId === id);
      const b = before.filter((r) => r.promptId === id);
      const engines = [...new Set(h.map((r) => r.engine))].sort().map((engine): EngineTrend => {
        const named = h.filter((r) => r.engine === engine && names(r, brand)).map((r) => r.runDate).sort();
        const q = (rs: RunRow[]) => rs.filter((r) => r.engine === engine && r.brands.length);
        const state = (rs: RunRow[]) => (q(rs).length ? q(rs).some((r) => names(r, brand)) : null);
        return { engine, firstSeen: named[0] ?? null, lastSeen: named.at(-1) ?? null, now: state(n), before: state(b) };
      });
      const gained = engines.filter((e) => e.before === false && e.now === true).map((e) => e.engine);
      const lost = engines.filter((e) => e.before === true && e.now === false).map((e) => e.engine);
      const absentNow = engines.filter((e) => e.now === false).map((e) => e.engine);
      const compBefore = new Set(b.flatMap((r) => r.brands.map(lc)).filter((x) => comp.has(x)));
      const newCompetitors = [...new Set(n.filter((r) => absentNow.includes(r.engine)).flatMap((r) => r.brands).filter((x) => comp.has(lc(x)) && !compBefore.has(lc(x))))];
      const change: PromptTrend["change"] = lost.length ? "lost" : gained.length ? "gained" : newCompetitors.length && b.length ? "competitor" : null;
      return { promptId: id, text: texts.get(id) ?? "", topicId: (n[0] ?? b[0] ?? h[0])?.topicId ?? "", engines, change, changedOn: lost.length ? lost : gained, newCompetitors };
    })
    .sort((a, b) => rank(a) - rank(b) || a.promptId.localeCompare(b.promptId));
}

const rank = (t: PromptTrend) => (t.change === "lost" ? 0 : t.change === "competitor" ? 1 : t.change === "gained" ? 2 : 3);

export const changedThisWeek = (trends: PromptTrend[]) => trends.filter((t) => t.change !== null);

export function renderChanged(trends: PromptTrend[], brand: string, limit = 12): string[] {
  const L: string[] = [];
  for (const t of changedThisWeek(trends).slice(0, limit)) {
    const what = t.change === "lost" ? `${brand} dropped out on ${t.changedOn.join(", ")}` : t.change === "gained" ? `${brand} newly named on ${t.changedOn.join(", ")}` : `${t.newCompetitors.join(", ")} now named where ${brand} is absent`;
    L.push(`${t.change === "lost" ? "▼" : t.change === "gained" ? "▲" : "•"} [${t.promptId}] ${t.text.slice(0, 70)} — ${what}`);
  }
  return L;
}
