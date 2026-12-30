/**
 * Stack Exchange API (keyless, 300 requests/day per IP). Software Recommendations is where people
 * ask "is there a tool that…"; Stack Overflow catches developer pain. Honours the `backoff` field.
 */
import { clip, evidenceId, isoDate, rivalIn, stripHtml, type CollectorResult, type Evidence } from "../types.js";
import { finish, isBlocked, parseJson, type CollectorOptions } from "./http.js";

export const SE_SITES = ["softwarerecs", "stackoverflow"] as const;

interface SeItem {
  title?: string;
  body?: string;
  link: string;
  owner?: { display_name?: string };
  creation_date?: number;
  score?: number;
}

export async function collectStackExchange(o: CollectorOptions): Promise<CollectorResult> {
  const items: Evidence[] = [];
  const seen = new Set<string>();
  let queries = 0,
    blocked = 0;
  const errors: string[] = [];
  outer: for (const seed of o.seeds.phrases) {
    for (const site of SE_SITES) {
      if (queries >= o.maxQueries || items.length >= o.max) break outer;
      const url = `https://api.stackexchange.com/2.3/search/advanced?order=desc&sort=relevance&q=${encodeURIComponent(seed)}&site=${site}&filter=withbody&pagesize=25`;
      const r = await o.get(url);
      queries++;
      if (isBlocked(r.status)) {
        blocked++;
        continue;
      }
      const data = r.status === 200 ? parseJson<{ items?: SeItem[]; backoff?: number; error_message?: string }>(r.body) : null;
      if (!data || data.error_message) {
        errors.push(data?.error_message ?? `HTTP ${r.status} for "${seed}" on ${site}`);
        continue;
      }
      for (const it of data.items ?? []) {
        const text = stripHtml(`${it.title ?? ""}. ${it.body ?? ""}`);
        if (text.length < 40) continue;
        const id = evidenceId("stackexchange", it.link, text);
        if (seen.has(id)) continue;
        seen.add(id);
        items.push({ id, source: "stackexchange", url: it.link, author: it.owner?.display_name, date: isoDate(it.creation_date), text: clip(text), title: it.title, weight: it.score, rival: rivalIn(text, o.seeds.rivals), seed });
        if (items.length >= o.max) break;
      }
      if (data.backoff) await o.sleep(data.backoff * 1000);
      else await o.sleep(200);
    }
  }
  return finish({ source: "stackexchange" as const, items, queries }, blocked, errors);
}
