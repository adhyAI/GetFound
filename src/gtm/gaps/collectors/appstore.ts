/**
 * Apple App Store customer reviews (public RSS, keyless) for rivals that have an app. Needs the
 * numeric app id in `gtm.gaps.rivalApps`. Reviews of 1–3 stars are the complaints; higher ones
 * are kept out. Google Play has no keyless feed and is reported as not available.
 */
import { clip, evidenceId, isoDate, type CollectorResult, type Evidence } from "../types.js";
import { finish, isBlocked, parseJson, type CollectorOptions } from "./http.js";

export interface RivalApp {
  name: string;
  appStoreId: string;
}

interface Entry {
  author?: { name?: { label?: string } };
  title?: { label?: string };
  content?: { label?: string };
  "im:rating"?: { label?: string };
  updated?: { label?: string };
  id?: { label?: string };
}

export async function collectAppStore(o: CollectorOptions & { apps: RivalApp[]; country?: string }): Promise<CollectorResult> {
  const items: Evidence[] = [];
  const seen = new Set<string>();
  let queries = 0,
    blocked = 0;
  const errors: string[] = [];
  if (!o.apps.length) return { source: "appstore", status: "empty", items, queries, note: "no rivalApps configured (gtm.gaps.rivalApps: [{name, appStoreId}])" };
  const country = o.country ?? "us";
  for (const app of o.apps) {
    for (const page of [1, 2]) {
      if (queries >= o.maxQueries || items.length >= o.max) break;
      const url = `https://itunes.apple.com/${country}/rss/customerreviews/page=${page}/id=${encodeURIComponent(app.appStoreId)}/sortBy=mostRecent/json`;
      const r = await o.get(url);
      queries++;
      if (isBlocked(r.status)) {
        blocked++;
        continue;
      }
      const data = r.status === 200 ? parseJson<{ feed?: { entry?: Entry[] | Entry } }>(r.body) : null;
      if (!data) {
        errors.push(`HTTP ${r.status} for ${app.name}`);
        continue;
      }
      const entries = Array.isArray(data.feed?.entry) ? data.feed!.entry : data.feed?.entry ? [data.feed.entry] : [];
      for (const e of entries) {
        const rating = Number(e["im:rating"]?.label ?? NaN);
        const text = `${e.title?.label ?? ""}. ${e.content?.label ?? ""}`;
        if (!(rating <= 3) || text.length < 40) continue;
        const link = `https://apps.apple.com/${country}/app/id${app.appStoreId}?see-all=reviews`;
        const id = evidenceId("appstore", `${link}#${e.id?.label ?? ""}`, text);
        if (seen.has(id)) continue;
        seen.add(id);
        items.push({ id, source: "appstore", url: link, author: e.author?.name?.label, date: isoDate(e.updated?.label), text: clip(text), title: `${app.name} review, ${rating}★`, weight: rating, rival: app.name, seed: app.name });
        if (items.length >= o.max) break;
      }
      await o.sleep(300);
    }
  }
  return finish({ source: "appstore" as const, items, queries }, blocked, errors);
}
