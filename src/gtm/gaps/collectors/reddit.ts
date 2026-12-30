/**
 * Reddit search through the public .json listings with a browser user agent. Reddit refuses
 * scripts often (403/429); that is reported as blocked and the Chrome reader can take over.
 */
import { clip, evidenceId, isoDate, rivalIn, type CollectorResult, type Evidence } from "../types.js";
import { BROWSER_UA, finish, isBlocked, parseJson, type CollectorOptions } from "./http.js";

interface Post {
  title?: string;
  selftext?: string;
  permalink: string;
  author?: string;
  created_utc?: number;
  score?: number;
  subreddit?: string;
}

export async function collectReddit(o: CollectorOptions & { communities?: string[] }): Promise<CollectorResult> {
  const items: Evidence[] = [];
  const seen = new Set<string>();
  let queries = 0,
    blocked = 0;
  const errors: string[] = [];
  const headers = { "user-agent": BROWSER_UA, accept: "application/json" };
  const scopes = o.communities?.length ? o.communities.map((c) => `https://www.reddit.com/r/${c.replace(/^r\//, "")}/search.json?restrict_sr=1&`) : ["https://www.reddit.com/search.json?"];
  outer: for (const seed of [...o.seeds.questions, ...o.seeds.phrases]) {
    for (const scope of scopes) {
      if (queries >= o.maxQueries || items.length >= o.max) break outer;
      const url = `${scope}q=${encodeURIComponent(seed)}&sort=relevance&t=year&limit=25`;
      const r = await o.get(url, headers);
      queries++;
      if (isBlocked(r.status)) {
        blocked++;
        if (blocked >= 2) break outer;
        await o.sleep(2000);
        continue;
      }
      const data = r.status === 200 ? parseJson<{ data?: { children?: { data: Post }[] } }>(r.body) : null;
      if (!data) {
        errors.push(`HTTP ${r.status} for "${seed}"`);
        continue;
      }
      for (const c of data.data?.children ?? []) {
        const p = c.data;
        const text = `${p.title ?? ""}. ${p.selftext ?? ""}`.replace(/\[removed\]|\[deleted\]/g, "");
        if (text.length < 40) continue;
        const link = `https://www.reddit.com${p.permalink}`;
        const id = evidenceId("reddit", link, text);
        if (seen.has(id)) continue;
        seen.add(id);
        items.push({ id, source: "reddit", url: link, author: p.author, date: isoDate(p.created_utc), text: clip(text), title: p.subreddit ? `r/${p.subreddit}` : undefined, weight: p.score, rival: rivalIn(text, o.seeds.rivals), seed });
        if (items.length >= o.max) break;
      }
      await o.sleep(1500);
    }
  }
  return finish({ source: "reddit" as const, items, queries }, blocked, errors);
}
