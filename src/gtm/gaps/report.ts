/** The gap report: a ranked table, one section per gap with linked quotes, the Sources table, what was not found. */
import fs from "node:fs";
import path from "node:path";
import { dataDir } from "../../config/load.js";
import { renderSources } from "./collectors/index.js";
import type { CollectorResult, Evidence, Gap, ProductCard, Seeds } from "./types.js";

export interface GapsResult {
  url: string;
  date: string;
  card: ProductCard;
  seeds: Seeds;
  sources: CollectorResult[];
  /** Evidence used for clustering (this run), by id. */
  evidence: Record<string, Evidence>;
  gaps: Gap[];
  fabricatedQuotes: number;
  rejectedClusters: number;
  offTopicClusters: number;
  /** Items stored in the database this run (0 when no config/db). */
  stored: { added: number; existing: number } | null;
  /** Set when clustering could not run (no Claude, no evidence). */
  note?: string;
}

const pct = (x: number) => `${Math.round(x * 100)}%`;
const q = (s: string) => s.replace(/\|/g, "\\|").replace(/\n/g, " ");
const short = (s: string, n: number) => (s.length > n ? s.slice(0, n - 1) + "…" : s);

function quoteLine(e: Evidence): string {
  const where = e.source === "reddit" && e.title ? e.title : e.source === "appstore" && e.title ? e.title : e.source;
  return `- "${short(q(e.text), 220)}" — ${where}${e.date ? `, ${e.date}` : ""} [link](${e.url})`;
}

export function renderGaps(r: GapsResult): string {
  const ok = r.sources.filter((s) => s.status === "ok").length;
  const total = Object.keys(r.evidence).length;
  const L: string[] = [];
  L.push(`# Where to start — ${r.card.name}`);
  L.push(`${r.date} · ${total} evidence items from ${ok} working source${ok === 1 ? "" : "s"} (${r.sources.length} tried) · ${r.card.oneLiner}`);
  L.push("");
  L.push("Every gap below is a **hypothesis** until its cheapest test confirms it. Quotes are verbatim and linked; counts are of collected items, not of the market.");
  if (r.note) L.push(`\n_${r.note}_`);
  const ranked = r.gaps.filter((g) => !g.thin);
  const thin = r.gaps.filter((g) => g.thin);
  L.push("");
  L.push("## Ranked gaps");
  if (!ranked.length) L.push("_No problem had enough evidence to rank (5 items or more). See thin evidence and the Sources table below._");
  else {
    L.push("| # | Problem (buyers' words) | Who has it | Evidence | Spread | Recent | Rival named | Fit | Score |");
    L.push("|---|---|---|---:|---|---|---|:-:|---:|");
    ranked.forEach((g, i) => {
      const s = g.score!;
      const rival = Object.entries(g.cluster.rivalsBlamed).sort((a, b) => b[1] - a[1])[0];
      L.push(`| ${i + 1} | ${q(short(g.cluster.label, 90))} | ${q(short(g.cluster.who, 50))} | ${s.n} | ${s.sources} src | ${s.dated ? `${pct(s.recency)} <${90}d` : "undated"} | ${rival ? `${rival[1]}× ${q(rival[0])}` : "—"} | ${g.cluster.fit.score} | ${s.total.toFixed(2)} |`);
    });
    L.push("");
    L.push(`Score = 0.30·evidence + 0.20·spread + 0.15·recency + 0.10·rival named + 0.25·fit. Evidence = 1 − 1/(1 + n/10); spread = sources ÷ ${ok} working; recency = share of dated items in the last 90 days; fit = Claude's 1–5 from the product card only.`);
  }
  ranked.forEach((g, i) => {
    const c = g.cluster,
      s = g.score!;
    L.push("");
    L.push(`## ${i + 1}. ${c.label}`);
    L.push(`**Who:** ${c.who}  `);
    L.push(`**Evidence:** ${s.n} items, ${s.sources} source${s.sources === 1 ? "" : "s"}, ${s.recent} of ${s.dated} dated items in the last 90 days${s.undated ? `, ${s.undated} undated` : ""}.  `);
    const rivals = Object.entries(c.rivalsBlamed).sort((a, b) => b[1] - a[1]);
    L.push(`**Rivals blamed:** ${rivals.length ? rivals.map(([n, k]) => `${n} (${k})`).join(", ") : "none named"}.  `);
    L.push(`**Fit ${c.fit.score}/5:** ${c.fit.why}${c.fit.cardLine ? ` _(card: "${c.fit.cardLine}")_` : ""}  `);
    L.push(`**Parts:** evidence ${s.evidence.toFixed(2)} · spread ${s.spread.toFixed(2)} · recency ${s.recency.toFixed(2)} · rival ${s.rivalBlame.toFixed(2)} · fit ${s.fit.toFixed(2)}`);
    L.push("");
    const quotes = c.quoteIds.map((id) => r.evidence[id]).filter(Boolean).sort((a, b) => (b.date ?? "").localeCompare(a.date ?? "") || (b.weight ?? 0) - (a.weight ?? 0));
    L.push(`Evidence (${Math.min(12, quotes.length)} of ${quotes.length}):`);
    for (const e of quotes.slice(0, 12)) L.push(quoteLine(e));
    L.push("");
    L.push(`**Not found:** ${c.notFound || "nothing noted"}  `);
    L.push(`**Cheapest test:** ${c.cheapestTest || "five conversations with the people named above"}`);
  });
  if (thin.length) {
    L.push("");
    L.push("## Thin evidence (fewer than 5 items; not ranked)");
    for (const g of thin) {
      const first = g.cluster.quoteIds.map((id) => r.evidence[id]).find(Boolean);
      L.push(`- ${q(g.cluster.label)} — ${g.cluster.who} (${g.cluster.quoteIds.length} item${g.cluster.quoteIds.length === 1 ? "" : "s"}, fit ${g.cluster.fit.score}/5)${first ? ` e.g. "${short(q(first.text), 140)}" [link](${first.url})` : ""}`);
    }
  }
  L.push("");
  L.push("## Product card (what fit was judged against)");
  L.push(`- Jobs: ${r.card.jobs.join("; ") || "unknown"}`);
  L.push(`- Features: ${r.card.features.join("; ") || "unknown"}`);
  L.push(`- Limits: ${r.card.limits.join("; ") || "none stated"}`);
  L.push(`- Pricing: ${r.card.pricing} · Payer: ${r.card.payer} · Rivals the site names: ${r.card.rivalsNamed.join(", ") || "none"}`);
  L.push(`- Read from: ${r.card.sources.join(", ") || "nothing fetched"}`);
  L.push("");
  L.push("## Sources");
  L.push(renderSources(r.sources));
  const failed = r.sources.filter((s) => s.status === "blocked" || s.status === "error");
  if (failed.length) L.push(`\n${failed.length} source${failed.length === 1 ? "" : "s"} did not work this run; their absence is not evidence of absence.`);
  if (r.fabricatedQuotes || r.rejectedClusters) L.push(`\nClustering rejected ${r.fabricatedQuotes} quote id${r.fabricatedQuotes === 1 ? "" : "s"} that matched no collected item and ${r.rejectedClusters} cluster${r.rejectedClusters === 1 ? "" : "s"} left without evidence.`);
  if (r.offTopicClusters) L.push(`\n${r.offTopicClusters} problem${r.offTopicClusters === 1 ? "" : "s"} dropped as word collisions with another domain (e.g. the same word meaning something else).`);
  L.push(`\nSearched for: ${r.seeds.phrases.slice(0, 12).map((p) => `"${p}"`).join(", ")}${r.seeds.phrases.length > 12 ? ` and ${r.seeds.phrases.length - 12} more` : ""}.`);
  return L.join("\n");
}

export function gapsPaths(root: string | undefined, host: string, date: string): { md: string; json: string } {
  const dir = path.join(dataDir(root), "reports");
  return { md: path.join(dir, `gaps-${host}-${date}.md`), json: path.join(dir, `gaps-${host}-${date}.json`) };
}

export function writeGaps(r: GapsResult, root?: string): { md: string; json: string; markdown: string } {
  const host = new URL(r.url).host.replace(/^www\./, "");
  const p = gapsPaths(root, host, r.date);
  fs.mkdirSync(path.dirname(p.md), { recursive: true });
  const markdown = renderGaps(r);
  fs.writeFileSync(p.md, markdown + "\n");
  fs.writeFileSync(p.json, JSON.stringify(r, null, 2));
  return { ...p, markdown };
}

/** The most recent saved report, if any (for `gtm_gaps_read` and `--apply`). */
export function readLastGaps(root?: string, host?: string): { result: GapsResult; path: string } | null {
  const dir = path.join(dataDir(root), "reports");
  if (!fs.existsSync(dir)) return null;
  const files = fs
    .readdirSync(dir)
    .filter((f) => /^gaps-.*\.json$/.test(f) && (!host || f.includes(`-${host}-`)))
    .sort()
    .reverse();
  if (!files.length) return null;
  const p = path.join(dir, files[0]);
  return { result: JSON.parse(fs.readFileSync(p, "utf8")) as GapsResult, path: p };
}
