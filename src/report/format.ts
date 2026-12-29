import Table from "cli-table3";
import pc from "picocolors";
import type { Summary } from "./summary.js";

export const pct = (v: number | null | undefined, digits = 0): string => (v === null || v === undefined || Number.isNaN(v) ? "—" : `${(v * 100).toFixed(digits)}%`);
export const num = (v: number | null | undefined, digits = 1): string => (v === null || v === undefined || Number.isNaN(v) ? "—" : v.toFixed(digits));

export function delta(cur: number | null, prev: number | null, opts: { pct?: boolean; lowerIsBetter?: boolean } = {}): string {
  if (cur === null || prev === null) return pc.dim("(no prior)");
  const d = cur - prev;
  if (Math.abs(d) < 1e-9) return pc.dim("±0");
  const s = opts.pct ? `${(d * 100).toFixed(1)} pts` : d.toFixed(2);
  const good = opts.lowerIsBetter ? d < 0 : d > 0;
  return (good ? pc.green : pc.red)(`${d > 0 ? "+" : ""}${s}`);
}

export function sparkline(values: (number | null)[]): string {
  const bars = "▁▂▃▄▅▆▇█";
  const nums = values.filter((v): v is number => v !== null);
  if (!nums.length) return "";
  const min = Math.min(...nums),
    max = Math.max(...nums);
  return values.map((v) => (v === null ? " " : bars[Math.min(7, Math.floor(((v - min) / (max - min || 1)) * 7.999))])).join("");
}

export function renderDashboard(s: Summary): string {
  const h = s.headline,
    p = s.previousHeadline;
  const out: string[] = [];
  out.push(pc.bold(`GetFound · AEO dashboard for ${pc.cyan(s.brand)}`));
  out.push(pc.dim(`${s.period.from} → ${s.period.to}  (vs ${s.previous.from} → ${s.previous.to})  ·  ${h.runs} executions · ${s.promptCount} prompts · engines: ${s.engines.map((e) => e.engine).join(", ") || "—"}`));
  if (!h.runs) {
    out.push("");
    out.push(pc.yellow("No executions in this period. Run `getfound run` first."));
    return out.join("\n");
  }
  out.push("");
  const kpi = new Table({ head: ["Visibility", "Rank", "Share of voice", "Avg position", "Citation share", "Cited in", "Sentiment +"], style: { head: ["cyan"] } });
  kpi.push([
    `${pc.bold(pct(h.visibility))}  ${delta(h.visibility, p.visibility, { pct: true })}`,
    h.rank ? `#${h.rank} of ${s.competitors.length}` : "—",
    `${pct(h.shareOfVoice)}  ${delta(h.shareOfVoice, p.shareOfVoice, { pct: true })}`,
    `${num(h.avgPosition)}  ${delta(h.avgPosition, p.avgPosition, { lowerIsBetter: true })}`,
    `${pct(h.citationShare)}  ${delta(h.citationShare, p.citationShare, { pct: true })}`,
    `${pct(h.citationCoverage)} of answers`,
    h.sentimentPositive === null ? "—" : `${h.sentimentPositive.toFixed(0)}% positive`,
  ]);
  out.push(kpi.toString());
  if (s.dailyVisibility.length > 1) out.push(`  daily visibility  ${sparkline(s.dailyVisibility.map((d) => d.value))}  ${pc.dim(`${s.dailyVisibility[0].date} … ${s.dailyVisibility.at(-1)!.date}`)}`);

  out.push("");
  out.push(pc.bold("Topics") + pc.dim("  (rank is the primary signal at topic level)"));
  const tt = new Table({ head: ["Topic", "Visibility", "Rank", "Leader", "Prompts", "Runs"], style: { head: ["cyan"] } });
  for (const t of s.topics) tt.push([t.name, pct(t.visibility), t.rank ? `#${t.rank}` : "—", t.leader ?? "—", t.prompts, t.runs]);
  out.push(tt.toString());

  out.push("");
  out.push(pc.bold("Engines"));
  const et = new Table({ head: ["Engine", "Visibility", "Share of voice", "Avg position", "Owned citation share", "Runs"], style: { head: ["cyan"] } });
  for (const e of s.engines) et.push([e.engine, pct(e.visibility), pct(e.shareOfVoice), num(e.avgPosition), pct(e.citationShare), e.runs]);
  out.push(et.toString());

  out.push("");
  out.push(pc.bold("Competitors") + pc.dim("  (visibility = share of answers that name at least one brand)"));
  const ct = new Table({ head: ["#", "Brand", "Visibility", "Share of voice", "Avg position", "Runs"], style: { head: ["cyan"] } });
  s.competitors.forEach((c, i) => ct.push([i + 1, c.brand === s.brand ? pc.cyan(pc.bold(c.brand)) : c.brand, pct(c.visibility), pct(c.shareOfVoice), num(c.avgPosition), c.runs]));
  out.push(ct.toString());
  if (s.unmapped.length) out.push(pc.dim(`  Unmapped brands seen in answers (add to competitors or excludeBrands): ${s.unmapped.map((u) => `${u.name} (${u.seen})`).join(", ")}`));

  out.push("");
  out.push(pc.bold("Citations"));
  if (!s.citationsByCategory.length) out.push(pc.dim("  no citations captured"));
  else {
    out.push("  " + s.citationsByCategory.map((c) => `${c.category} ${pct(c.share)}`).join("  ·  "));
    const dt = new Table({ head: ["Domain", "Category", "Citations", "Share"], style: { head: ["cyan"] } });
    for (const d of s.topDomains.slice(0, 10)) dt.push([d.domain, d.category, d.count, pct(d.share, 1)]);
    out.push(dt.toString());
  }
  if (s.topCompetitorPages.length) {
    out.push(pc.bold("  Competitor pages AI keeps citing") + pc.dim(" — study these; `getfound recommend` turns them into briefs"));
    for (const p of s.topCompetitorPages.slice(0, 5)) out.push(`   ${p.count}× ${p.url}`);
  }

  if (s.sentimentThemes.length) {
    out.push("");
    out.push(pc.bold("Sentiment themes") + pc.dim(" (claims about you; positive + negative = 100%)"));
    const st = new Table({ head: ["Theme", "Positive", "Negative"], style: { head: ["cyan"] } });
    for (const t of s.sentimentThemes) st.push([t.theme, t.positive, t.negative]);
    out.push(st.toString());
  }

  out.push("");
  out.push(readingGuide(s));
  return out.join("\n");
}

/** Profound University-style interpretation lines. */
export function readingGuide(s: Summary): string {
  const h = s.headline;
  const lines: string[] = [];
  if (h.visibility !== null && h.citationShare !== null) {
    if (h.visibility >= 0.4 && h.citationShare < 0.1) lines.push("High visibility, low citation share → other people's pages tell your story. Priority: earn/own the cited pages.");
    if (h.visibility < 0.2 && h.citationShare >= 0.2) lines.push("Low visibility, high citation share → your pages are read but your name is not in the answer. Fix on-page: name the brand near the liftable answer.");
    if (h.visibility < 0.2 && h.citationShare < 0.1) lines.push("Low visibility and low citation share → AI does not see you yet. Start with discovery prompts you lose and the pages competitors are cited from.");
  }
  if (s.dailyVisibility.length < 7) lines.push(`Only ${s.dailyVisibility.length} day(s) of data — wait ~7 days before treating numbers as a baseline.`);
  return lines.length ? pc.dim(lines.map((l) => "ℹ " + l).join("\n")) : "";
}
