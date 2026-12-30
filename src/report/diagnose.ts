import type { DB } from "../db/db.js";
import type { Config } from "../config/schema.js";
import { daysAgoET, todayET } from "../db/db.js";
import { loadRuns, type RunRow } from "../metrics/query.js";
import { visibility, citationShare } from "../metrics/compute.js";
import { estimate, overallVerdict, pairedTest, type Estimate, type PairedResult } from "../metrics/stats.js";
import { baselineNote, mde, pct, pts } from "./fmt.js";
import { baselineInfo, visibilityObs } from "./summary.js";

/**
 * Profound University's six-question drop diagnosis:
 * 1 which platforms moved · 2 which topics fell furthest · 3 which prompts inside them changed ·
 * 4 what changed in citations · 5 one platform or all · 6 root cause → one of four actions
 * (create owned content / improve existing / pursue earned media / accept structural limit).
 *
 * The "is it real?" test (docs/statistics.md): per engine, a paired t-test on per-prompt means
 * before vs after; the overall move is real only if at least two engines are significant at
 * p < 0.05 AND the move exceeds the 3-point minimum effect. Interval overlap is not used.
 */
export interface Diagnosis {
  window: { from: string; to: string };
  baseline: { from: string; to: string };
  overall: { now: number | null; before: number | null; delta: number | null; normalDailyMove: number | null; significant: boolean; reason: string; est: Estimate; significantEngines: number };
  engines: { engine: string; now: number | null; before: number | null; delta: number | null; test: PairedResult }[];
  topics: { topicId: string; name: string; now: number | null; before: number | null; delta: number | null }[];
  prompts: { promptId: string; text: string; topicId: string; now: number | null; before: number | null; delta: number | null; enginesMoved: string[] }[];
  citations: { domain: string; category: string; before: number; now: number; delta: number }[];
  ownedCitationShare: { now: number | null; before: number | null };
  scope: "one-engine" | "several-engines" | "all-engines" | "none";
  baselineNote: string;
  text: string;
}

const delta = (a: number | null, b: number | null) => (a === null || b === null ? null : a - b);
/** Minimum effect size for an engine to count as "moved" (and for the overall verdict). */
export const MIN_EFFECT = 0.03;

export function diagnose(db: DB, cfg: Config, opts: { since?: string; windowDays?: number } = {}): Diagnosis {
  const to = todayET();
  const win = opts.windowDays ?? 7;
  const from = opts.since ?? daysAgoET(win - 1);
  const bTo = daysAgoET(win);
  const bFrom = daysAgoET(2 * win - 1);
  const brand = cfg.brand.name;
  const now = loadRuns(db, { from, to });
  const before = loadRuns(db, { from: bFrom, to: bTo });

  // normal daily movement from the full history (mean abs day-over-day change), kept as context
  const all = loadRuns(db, { from: daysAgoET(60), to });
  const byDay = new Map<string, RunRow[]>();
  for (const r of all) (byDay.get(r.runDate) ?? byDay.set(r.runDate, []).get(r.runDate)!).push(r);
  const series = [...byDay.keys()].sort().map((d) => visibility(byDay.get(d)!, brand)).filter((v): v is number => v !== null);
  const moves = series.slice(1).map((v, i) => Math.abs(v - series[i]));
  const normal = moves.length ? moves.reduce((a, b) => a + b, 0) / moves.length : null;

  const overallNow = visibility(now, brand),
    overallBefore = visibility(before, brand);
  const od = delta(overallNow, overallBefore);

  const engines = [...new Set([...now, ...before].map((r) => r.engine))].sort().map((e) => {
    const nr = now.filter((r) => r.engine === e),
      br = before.filter((r) => r.engine === e);
    const n = visibility(nr, brand),
      b = visibility(br, brand);
    return { engine: e, now: n, before: b, delta: delta(n, b), test: pairedTest(visibilityObs(br, brand), visibilityObs(nr, brand)) };
  });
  const verdict = overallVerdict(
    engines.map((e) => e.test),
    od,
    MIN_EFFECT,
  );
  const moved = engines.filter((e) => e.delta !== null && Math.abs(e.delta) > MIN_EFFECT && e.test.significant);
  const scope: Diagnosis["scope"] = !moved.length ? "none" : moved.length === engines.length ? "all-engines" : moved.length === 1 ? "one-engine" : "several-engines";

  const topics = cfg.topics
    .map((t) => {
      const n = visibility(now.filter((r) => r.topicId === t.id), brand),
        b = visibility(before.filter((r) => r.topicId === t.id), brand);
      return { topicId: t.id, name: t.name, now: n, before: b, delta: delta(n, b) };
    })
    .sort((a, b) => (a.delta ?? 0) - (b.delta ?? 0));

  const texts = new Map((db.prepare(`SELECT id, text FROM prompts`).all() as { id: string; text: string }[]).map((p) => [p.id, p.text]));
  const pids = [...new Set([...now, ...before].map((r) => r.promptId))];
  const prompts = pids
    .map((id) => {
      const nr = now.filter((r) => r.promptId === id),
        br = before.filter((r) => r.promptId === id);
      const n = visibility(nr, brand),
        b = visibility(br, brand);
      const enginesMoved = [...new Set(nr.map((r) => r.engine))].filter((e) => {
        const x = visibility(nr.filter((r) => r.engine === e), brand),
          y = visibility(br.filter((r) => r.engine === e), brand);
        return x !== null && y !== null && Math.abs(x - y) > 0.2;
      });
      return { promptId: id, text: texts.get(id) ?? "", topicId: nr[0]?.topicId ?? br[0]?.topicId ?? "", now: n, before: b, delta: delta(n, b), enginesMoved };
    })
    .filter((p) => p.delta !== null)
    .sort((a, b) => (a.delta ?? 0) - (b.delta ?? 0))
    .slice(0, 12);

  const count = (rs: RunRow[]) => {
    const m = new Map<string, { category: string; n: number }>();
    for (const r of rs) for (const c of r.citations) (m.get(c.domain) ?? m.set(c.domain, { category: c.category, n: 0 }).get(c.domain)!).n++;
    return m;
  };
  const cn = count(now),
    cb = count(before);
  const normN = now.length || 1,
    normB = before.length || 1;
  const citations = [...new Set([...cn.keys(), ...cb.keys()])]
    .map((domain) => {
      const a = (cb.get(domain)?.n ?? 0) / normB,
        b = (cn.get(domain)?.n ?? 0) / normN;
      return { domain, category: (cn.get(domain) ?? cb.get(domain))!.category, before: a, now: b, delta: b - a };
    })
    .sort((a, b) => Math.abs(b.delta) - Math.abs(a.delta))
    .slice(0, 12);

  const diag: Diagnosis = {
    window: { from, to },
    baseline: { from: bFrom, to: bTo },
    overall: { now: overallNow, before: overallBefore, delta: od, normalDailyMove: normal, significant: verdict.real, reason: verdict.reason, est: estimate(visibilityObs(now, brand)), significantEngines: verdict.significantEngines },
    engines,
    topics,
    prompts,
    citations,
    ownedCitationShare: { now: citationShare(now, "owned"), before: citationShare(before, "owned") },
    scope,
    baselineNote: baselineNote(baselineInfo(db, cfg)),
    text: "",
  };
  diag.text = renderDiagnosis(diag, cfg);
  return diag;
}

export function renderDiagnosis(d: Diagnosis, cfg: Config): string {
  const L: string[] = [];
  const sign = (x: number | null) => pts(x);
  L.push(`Diagnosis for ${cfg.brand.name} — ${d.window.from}→${d.window.to} vs ${d.baseline.from}→${d.baseline.to}`);
  if (d.baselineNote) L.push(`! ${d.baselineNote}`);
  L.push(`Overall visibility ${pct(d.overall.before)} → ${pct(d.overall.now)} (${sign(d.overall.delta)}). ${d.overall.significant ? "This move is real: " : "This is within noise — do not react yet: "}${d.overall.reason}.`);
  const m = mde(d.overall.est);
  L.push(`Normal daily movement ≈ ${d.overall.normalDailyMove === null ? "unknown" : (d.overall.normalDailyMove * 100).toFixed(1) + " pts"}${m ? "; " + m : ""}.`);
  L.push("");
  L.push("1) Which platforms moved?  (paired test on per-prompt means; p < 0.05 and > 3 pts = moved)");
  for (const e of d.engines) {
    const t = e.test;
    const p = t.p === null ? t.note || "no test" : `p=${t.p < 0.001 ? "<0.001" : t.p.toFixed(3)} on ${t.n} prompts${t.note ? ", " + t.note : ""}`;
    L.push(`   ${e.engine.padEnd(11)} ${pct(e.before)} → ${pct(e.now)}  ${sign(e.delta).padStart(10)}  ${t.significant && Math.abs(e.delta ?? 0) > MIN_EFFECT ? "MOVED" : "noise"} (${p})`);
  }
  L.push(`   Scope: ${d.scope}${d.scope === "one-engine" ? " — platform-specific (model/retrieval change on that engine is the likely cause)" : d.scope === "all-engines" ? " — cross-platform (your content or the citation supply changed)" : ""}`);
  L.push("");
  L.push("2) Which topics fell furthest?");
  for (const t of d.topics.slice(0, 5)) L.push(`   ${t.name.padEnd(28)} ${pct(t.before)} → ${pct(t.now)}  ${sign(t.delta)}`);
  L.push("");
  L.push("3) Which prompts changed?");
  for (const p of d.prompts.slice(0, 8)) L.push(`   ${sign(p.delta).padStart(10)}  [${p.promptId}] ${p.text.slice(0, 80)}${p.enginesMoved.length ? `  (moved on ${p.enginesMoved.join(", ")})` : ""}`);
  L.push("");
  L.push("4) What changed in citations? (citations per run)");
  L.push(`   owned citation share ${pct(d.ownedCitationShare.before)} → ${pct(d.ownedCitationShare.now)}`);
  for (const c of d.citations.slice(0, 8)) L.push(`   ${(c.delta > 0 ? "+" : "") + c.delta.toFixed(2)}  ${c.domain} (${c.category})`);
  L.push("");
  L.push("5) One platform or all? → " + d.scope);
  L.push("");
  L.push("6) Root cause → action (pick one): create owned content · improve existing content · pursue earned media · accept structural limit.");
  L.push("   Run `getfound recommend` to turn the prompts above into briefs.");
  return L.join("\n");
}
