/**
 * `getfound gaps <url>`: product card → seeds → collectors → store → clusters → scored gaps → report.
 * Works without a config (nothing stored, no competitors known); with one, evidence is kept in
 * gtm_evidence and the configured competitors count as rivals.
 */
import type { Config } from "../../config/schema.js";
import type { DB } from "../../db/db.js";
import { todayET } from "../../db/db.js";
import { llmAvailable } from "../../llm/client.js";
import { clusterEvidence } from "./cluster.js";
import { collectAll, type CollectAllOptions } from "./collectors/index.js";
import { productCard, type AskJson } from "./product.js";
import type { GapsResult } from "./report.js";
import { rankGaps } from "./score.js";
import { seedsFrom } from "./seeds.js";
import { storeEvidence } from "./store.js";
import { HTTP_SOURCES, type ProductCard, type SourceId } from "./types.js";

export interface FindGapsOptions {
  cfg?: Config;
  db?: DB;
  sources?: SourceId[];
  maxPerSource?: number;
  /** Claude for the card and the clusters; injectable for tests. */
  ask?: AskJson;
  /** A ready card (tests, or a re-run that keeps yesterday's). */
  card?: ProductCard;
  fetchPages?: (url: string) => Promise<{ url: string; text: string }[]>;
  collect?: Pick<CollectAllOptions, "get" | "sleep" | "githubToken">;
  /** Chrome review collectors run by the caller (PR3); returns extra results. */
  chrome?: (seeds: ReturnType<typeof seedsFrom>) => Promise<Awaited<ReturnType<typeof collectAll>>>;
  onProgress?: (m: string) => void;
  today?: string;
}

/** Rough wall-clock estimate so the person knows what they are starting. */
export function gapsBudget(sources: SourceId[], chromePages = 0): { requests: number; seconds: number } {
  const http = sources.filter((s) => (HTTP_SOURCES as readonly string[]).includes(s)).length;
  const requests = http * 20;
  const seconds = requests * 1 + chromePages * 15 + 60; // + Claude
  return { requests, seconds };
}

export async function findGaps(url: string, o: FindGapsOptions = {}): Promise<GapsResult> {
  const say = o.onProgress ?? (() => {});
  const today = o.today ?? todayET();
  const model = o.cfg?.llm.model ?? "claude-sonnet-5-6";
  const llm = llmAvailable();
  if (!o.ask && !o.card && !llm.ok) throw new Error("Claude is needed to read the product site and name the problems (ANTHROPIC_API_KEY or the `claude` CLI). Collect-only is not useful without it.");

  say("reading the product site…");
  const card = o.card ?? (await productCard(url, { model, ask: o.ask, fetchPages: o.fetchPages, brandName: o.cfg?.brand.name }));
  const seeds = seedsFrom(card, o.cfg);
  say(`seeds: ${seeds.jobs.length} jobs, ${seeds.rivals.length} rivals, ${seeds.phrases.length} phrases`);

  const collected = await collectAll(seeds, o.cfg, { sources: o.sources, maxPerSource: o.maxPerSource, onProgress: say, ...o.collect });
  if (o.chrome) {
    const extra = await o.chrome(seeds);
    collected.results.push(...extra.results);
    const seen = new Set(collected.items.map((i) => i.id));
    for (const it of extra.items) if (!seen.has(it.id)) collected.items.push(it);
  }
  const stored = o.db ? storeEvidence(o.db, today, collected.items) : null;
  const evidence = Object.fromEntries(collected.items.map((e) => [e.id, e]));
  const base: GapsResult = { url, date: today, card, seeds, sources: collected.results, evidence, gaps: [], fabricatedQuotes: 0, rejectedClusters: 0, offTopicClusters: 0, stored };
  if (!collected.items.length) return { ...base, note: "No evidence was collected, so there is nothing to cluster. Check the Sources table: blocked or errored sources are the first thing to fix." };

  const byId = new Map(collected.items.map((e) => [e.id, e]));
  const okSources = collected.results.filter((r) => r.status === "ok").length;
  const out = await clusterEvidence(collected.items, card, { model, ask: o.ask, onProgress: say });
  const gaps = rankGaps(out.clusters, byId, okSources, today);
  return { ...base, gaps, fabricatedQuotes: out.fabricatedQuotes, rejectedClusters: out.rejectedClusters, offTopicClusters: out.offTopicClusters };
}
