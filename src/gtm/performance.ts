/**
 * Search performance: sort a Search Console export (Pages or Queries) by what to do next.
 * Works with Search Console's own CSV (first column is the page or query; needs Clicks,
 * Impressions and Position columns: turn on all four boxes before exporting).
 */
import { parseCsv } from "./csv.js";

export type PerfBucket = "Falling: refresh" | "Close: improve first" | "Seen but not clicked: fix the title or offer" | "Relevant but weak: add proof and links" | "Working: leave alone" | "Too early to judge";

export interface PerfRow {
  key: string;
  clicks: number;
  impressions: number;
  position: number;
  impressionsBefore: number;
  clicksBefore: number;
}

export interface PerfReport {
  totals: { clicks: number; impressions: number; clicksBefore?: number; impressionsBefore?: number };
  buckets: Record<PerfBucket, PerfRow[]>;
  min: number;
}

export function parseSearchConsoleCsv(text: string): Map<string, { clicks: number; impressions: number; position: number }> {
  const rows = parseCsv(text);
  if (!rows.length) throw new Error("Empty CSV");
  const h = rows[0].map((x) => x.trim().toLowerCase());
  const ix = (k: string) => h.findIndex((x) => x.startsWith(k));
  const ci = ix("clicks");
  const ii = ix("impressions");
  const pi = ix("position");
  if (ci < 0 || ii < 0 || pi < 0) throw new Error("Need Clicks, Impressions and Position columns. In Search Console, turn on all four boxes before exporting.");
  const n = (s: string | undefined) => Number((s ?? "").replace(/,/g, "").replace(/%$/, "") || 0);
  const out = new Map<string, { clicks: number; impressions: number; position: number }>();
  for (const r of rows.slice(1)) if (r[0]) out.set(r[0], { clicks: n(r[ci]), impressions: n(r[ii]), position: n(r[pi]) });
  return out;
}

export function searchPerformance(nowCsv: string, beforeCsv?: string, min = 100): PerfReport {
  const now = parseSearchConsoleCsv(nowCsv);
  const old = beforeCsv ? parseSearchConsoleCsv(beforeCsv) : new Map<string, { clicks: number; impressions: number; position: number }>();
  const buckets: Record<PerfBucket, PerfRow[]> = {
    "Falling: refresh": [],
    "Close: improve first": [],
    "Seen but not clicked: fix the title or offer": [],
    "Relevant but weak: add proof and links": [],
    "Working: leave alone": [],
    "Too early to judge": [],
  };
  for (const [k, v] of now) {
    const o = old.get(k) ?? { clicks: 0, impressions: 0, position: 0 };
    const ctr = v.impressions ? v.clicks / v.impressions : 0;
    let b: PerfBucket;
    if (o.impressions >= min && v.impressions < 0.7 * o.impressions && (o.clicks < 10 || v.clicks < 0.7 * o.clicks)) b = "Falling: refresh";
    else if (v.impressions < min) b = "Too early to judge";
    else if (v.position >= 4 && v.position <= 15) b = "Close: improve first";
    else if (v.position > 15) b = "Relevant but weak: add proof and links";
    else if (ctr < 0.02) b = "Seen but not clicked: fix the title or offer";
    else b = "Working: leave alone";
    buckets[b].push({ key: k, clicks: v.clicks, impressions: v.impressions, position: v.position, impressionsBefore: o.impressions, clicksBefore: o.clicks });
  }
  for (const [k, o] of old) if (!now.has(k) && o.impressions >= min) buckets["Falling: refresh"].push({ key: k, clicks: 0, impressions: 0, position: 0, impressionsBefore: o.impressions, clicksBefore: o.clicks });
  for (const l of Object.values(buckets)) l.sort((a, b) => Math.max(b.impressions, b.impressionsBefore) - Math.max(a.impressions, a.impressionsBefore));
  const sum = (m: Map<string, { clicks: number; impressions: number }>, f: "clicks" | "impressions") => Array.from(m.values()).reduce((s, v) => s + v[f], 0);
  return {
    totals: { clicks: sum(now, "clicks"), impressions: sum(now, "impressions"), ...(beforeCsv ? { clicksBefore: sum(old, "clicks"), impressionsBefore: sum(old, "impressions") } : {}) },
    buckets,
    min,
  };
}

export function renderPerformance(r: PerfReport): string {
  const L: string[] = [];
  L.push(`**Total:** ${r.totals.clicks.toFixed(0)} clicks, ${r.totals.impressions.toFixed(0)} impressions` + (r.totals.clicksBefore !== undefined ? `. Before: ${r.totals.clicksBefore.toFixed(0)} clicks, ${r.totals.impressionsBefore!.toFixed(0)} impressions` : ""));
  for (const [name, l] of Object.entries(r.buckets) as [PerfBucket, PerfRow[]][]) {
    if (!l.length) continue;
    L.push("", `### ${name} (${l.length})`);
    if (name === "Too early to judge") {
      L.push(`Fewer than ${r.min} impressions each.`);
      continue;
    }
    L.push("| Page or query | Impressions | Clicks | Position | Impressions before |", "| --- | --- | --- | --- | --- |");
    for (const x of l.slice(0, 15)) L.push(`| ${x.key} | ${x.impressions.toFixed(0)} | ${x.clicks.toFixed(0)} | ${x.position ? x.position.toFixed(1) : "gone"} | ${x.impressionsBefore ? x.impressionsBefore.toFixed(0) : "not listed"} |`);
  }
  L.push("", "Judge by signups first, visits second, impressions last. Compare equal periods; under about 100 impressions say \"too early\"; wait eight weeks on a new site.");
  return L.join("\n");
}
