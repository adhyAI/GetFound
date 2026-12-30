/** Runs the HTTP collectors one after another (keyless quotas are small), de-duplicates across sources. */
import type { Config } from "../../../config/schema.js";
import { CHROME_SOURCES, HTTP_SOURCES, isSource, relevant, type CollectorResult, type Evidence, type Seeds, type SourceId } from "../types.js";
import { collectAppStore } from "./appstore.js";
import { collectGithub } from "./github.js";
import { collectHn } from "./hn.js";
import { defaultSleep, httpGet, type CollectorOptions, type HttpGet } from "./http.js";
import { collectReddit } from "./reddit.js";
import { collectStackExchange } from "./stackexchange.js";
import { collectSuggest } from "./suggest.js";

export interface CollectAllOptions {
  sources?: SourceId[];
  /** Most items per source. */
  maxPerSource?: number;
  get?: HttpGet;
  sleep?: (ms: number) => Promise<void>;
  onProgress?: (m: string) => void;
  debug?: (m: string) => void;
  githubToken?: string;
}

export interface CollectAllResult {
  results: CollectorResult[];
  /** De-duplicated across sources, in collection order. */
  items: Evidence[];
}

/** Per-source request budgets that stay inside the keyless quotas. */
export const QUERY_BUDGET: Record<(typeof HTTP_SOURCES)[number], number> = { hn: 20, stackexchange: 24, github: 8, reddit: 12, appstore: 12, suggest: 36 };
/** Suggestions are weak evidence (no author, no date); they must not outnumber the rest. */
export const ITEM_CAP: Partial<Record<(typeof HTTP_SOURCES)[number], number>> = { suggest: 40 };

export function pickSources(requested: string[] | undefined, cfg?: Config, opts: { chrome?: boolean } = {}): SourceId[] {
  const list = requested?.length ? requested : cfg?.gtm.gaps.sources.length ? cfg.gtm.gaps.sources : [...HTTP_SOURCES, ...(opts.chrome && cfg ? CHROME_SOURCES : [])];
  const bad = list.filter((s) => !isSource(s));
  if (bad.length) throw new Error(`Unknown source(s): ${bad.join(", ")}. Known: ${[...HTTP_SOURCES, "g2", "capterra", "trustpilot", "producthunt"].join(", ")}`);
  return list as SourceId[];
}

export async function collectAll(seeds: Seeds, cfg: Config | undefined, opts: CollectAllOptions = {}): Promise<CollectAllResult> {
  const sources = (opts.sources ?? [...HTTP_SOURCES]).filter((s) => (HTTP_SOURCES as readonly string[]).includes(s)) as (typeof HTTP_SOURCES)[number][];
  const results: CollectorResult[] = [];
  const seen = new Set<string>();
  const items: Evidence[] = [];
  for (const source of sources) {
    const o: CollectorOptions = { seeds, max: Math.min(opts.maxPerSource ?? 150, ITEM_CAP[source] ?? Infinity), get: opts.get ?? httpGet, sleep: opts.sleep ?? defaultSleep, maxQueries: QUERY_BUDGET[source], token: source === "github" ? (opts.githubToken ?? process.env.GITHUB_TOKEN) : undefined, debug: opts.debug };
    opts.onProgress?.(`${source}: searching…`);
    let r: CollectorResult;
    try {
      r =
        source === "hn" ? await collectHn(o)
        : source === "stackexchange" ? await collectStackExchange(o)
        : source === "github" ? await collectGithub(o)
        : source === "reddit" ? await collectReddit({ ...o, communities: cfg?.gtm.gaps.communities })
        : source === "appstore" ? await collectAppStore({ ...o, apps: cfg?.gtm.gaps.rivalApps ?? [] })
        : await collectSuggest(o);
    } catch (e) {
      r = { source, status: "error", items: [], queries: 0, note: `${(e as Error).name}: ${(e as Error).message}`.slice(0, 300) };
    }
    const kept: Evidence[] = [];
    let offTopic = 0;
    for (const it of r.items) {
      if (!relevant(it, seeds.rivals)) {
        offTopic++;
        continue;
      }
      kept.push(it);
      if (seen.has(it.id)) continue;
      seen.add(it.id);
      items.push(it);
    }
    r = { ...r, items: kept, note: offTopic ? `${r.note ? r.note + "; " : ""}${offTopic} off-topic dropped` : r.note };
    if (r.status === "ok" && !kept.length) r.status = "empty";
    results.push(r);
    opts.onProgress?.(`${source}: ${r.status}${r.items.length ? `, ${r.items.length} items` : ""}${r.note ? ` (${r.note})` : ""}`);
  }
  return { results, items };
}

/** The Sources table: every collector, its status and count. Blocked and error rows are printed as such. */
export function renderSources(results: CollectorResult[]): string {
  const L = ["| Source | Status | Items | Requests | Note |", "|---|---|---:|---:|---|"];
  for (const r of results) L.push(`| ${r.source} | ${r.status === "ok" ? "ok" : r.status === "empty" ? "empty" : `**${r.status}**`} | ${r.items.length} | ${r.queries} | ${r.note ?? ""} |`);
  return L.join("\n");
}
