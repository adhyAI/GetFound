/** Hacker News through the Algolia search API (keyless). Stories and comments matching each seed. */
import { clip, evidenceId, isoDate, rivalIn, stripHtml, type CollectorResult, type Evidence } from "../types.js";
import { finish, isBlocked, parseJson, type CollectorOptions } from "./http.js";

interface Hit {
  objectID: string;
  title?: string | null;
  story_title?: string | null;
  comment_text?: string | null;
  story_text?: string | null;
  author?: string;
  created_at?: string;
  points?: number | null;
}

export async function collectHn(o: CollectorOptions): Promise<CollectorResult> {
  const items: Evidence[] = [];
  const seen = new Set<string>();
  let queries = 0,
    blocked = 0;
  const errors: string[] = [];
  for (const seed of o.seeds.phrases) {
    if (queries >= o.maxQueries || items.length >= o.max) break;
    const url = `https://hn.algolia.com/api/v1/search?query=${encodeURIComponent(seed)}&tags=(story,comment)&hitsPerPage=30`;
    const r = await o.get(url);
    queries++;
    if (isBlocked(r.status)) {
      blocked++;
      continue;
    }
    const data = r.status === 200 ? parseJson<{ hits: Hit[] }>(r.body) : null;
    if (!data) {
      errors.push(`HTTP ${r.status} for "${seed}"`);
      continue;
    }
    for (const h of data.hits ?? []) {
      const text = stripHtml(h.comment_text || h.story_text || h.title || "");
      if (text.length < 40) continue;
      const link = `https://news.ycombinator.com/item?id=${h.objectID}`;
      const id = evidenceId("hn", link, text);
      if (seen.has(id)) continue;
      seen.add(id);
      items.push({ id, source: "hn", url: link, author: h.author, date: isoDate(h.created_at), text: clip(text), title: (h.title || h.story_title || undefined) ?? undefined, weight: h.points ?? undefined, rival: rivalIn(text, o.seeds.rivals), seed });
      if (items.length >= o.max) break;
    }
    await o.sleep(300);
  }
  return finish({ source: "hn" as const, items, queries }, blocked, errors);
}
