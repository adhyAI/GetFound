/**
 * GitHub issue search. Unauthenticated: 10 requests a minute, so the query budget is small and
 * rivals come first (open issues people file against a rival are the sharpest complaints).
 * GITHUB_TOKEN (optional) lifts the limit. 403/429 = rate limit = blocked, said plainly.
 */
import { nugget } from "../seeds.js";
import { clip, evidenceId, isoDate, rivalIn, type CollectorResult, type Evidence } from "../types.js";
import { finish, isBlocked, parseJson, type CollectorOptions } from "./http.js";

interface Issue {
  title: string;
  body?: string | null;
  html_url: string;
  user?: { login?: string };
  created_at?: string;
  reactions?: { total_count?: number };
  pull_request?: unknown;
}

export async function collectGithub(o: CollectorOptions): Promise<CollectorResult> {
  const items: Evidence[] = [];
  const seen = new Set<string>();
  let queries = 0,
    blocked = 0;
  const errors: string[] = [];
  const queriesToRun = [...o.seeds.rivals.map((r) => `"${r}" is:issue`), ...o.seeds.jobs.map((j) => nugget(j)).filter(Boolean).map((k) => `${k} is:issue`)];
  const headers: Record<string, string> = { accept: "application/vnd.github+json", "x-github-api-version": "2022-11-28" };
  if (o.token) headers.authorization = `Bearer ${o.token}`;
  for (const q of queriesToRun) {
    if (queries >= o.maxQueries || items.length >= o.max) break;
    const url = `https://api.github.com/search/issues?q=${encodeURIComponent(q)}&sort=reactions&order=desc&per_page=30`;
    const r = await o.get(url, headers);
    queries++;
    if (isBlocked(r.status)) {
      blocked++;
      if (r.status === 403 || r.status === 429) break; // rate limited: stop instead of digging the hole
      continue;
    }
    const data = r.status === 200 ? parseJson<{ items?: Issue[] }>(r.body) : null;
    if (!data) {
      errors.push(`HTTP ${r.status} for ${q}`);
      continue;
    }
    const seed = q.replace(/"|\s*is:issue/g, "").trim();
    for (const it of data.items ?? []) {
      if (it.pull_request) continue;
      const text = `${it.title}. ${(it.body ?? "").replace(/```[\s\S]*?```/g, " ")}`;
      if (text.length < 40) continue;
      const id = evidenceId("github", it.html_url, text);
      if (seen.has(id)) continue;
      seen.add(id);
      items.push({ id, source: "github", url: it.html_url, author: it.user?.login, date: isoDate(it.created_at), text: clip(text), title: it.title, weight: it.reactions?.total_count, rival: rivalIn(text, o.seeds.rivals), seed });
      if (items.length >= o.max) break;
    }
    await o.sleep(o.token ? 500 : 6500);
  }
  return finish({ source: "github" as const, items, queries }, blocked, errors);
}
