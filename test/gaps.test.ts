import { describe, it, expect } from "vitest";
import { ConfigSchema } from "../src/config/schema.js";
import { openMemoryDb, schemaVersion } from "../src/db/db.js";
import { seedsFrom, categoryCore } from "../src/gtm/gaps/seeds.js";
import { evidenceId, rivalIn, isoDate, clip, type ProductCard, type Seeds } from "../src/gtm/gaps/types.js";
import { collectHn } from "../src/gtm/gaps/collectors/hn.js";
import { collectStackExchange } from "../src/gtm/gaps/collectors/stackexchange.js";
import { collectGithub } from "../src/gtm/gaps/collectors/github.js";
import { collectReddit } from "../src/gtm/gaps/collectors/reddit.js";
import { collectAppStore } from "../src/gtm/gaps/collectors/appstore.js";
import { collectSuggest } from "../src/gtm/gaps/collectors/suggest.js";
import { collectAll, pickSources, renderSources } from "../src/gtm/gaps/collectors/index.js";
import type { HttpGet, HttpResponse } from "../src/gtm/gaps/collectors/http.js";
import { storeEvidence, listEvidence, evidenceCounts } from "../src/gtm/gaps/store.js";

const card: ProductCard = { name: "Acme", oneLiner: "proposal software for freelancers", jobs: ["write proposals faster", "get proposals signed"], features: ["templates", "e-sign"], limits: ["no invoicing (coming soon)"], pricing: "$19/mo", payer: "businesses", rivalsNamed: ["Bonsai", "PandaDoc"], sources: ["https://acme.test"] };
const cfg = ConfigSchema.parse({ category: "proposal software for freelancers", brand: { name: "Acme" }, competitors: [{ name: "Notion" }], topics: [{ id: "t", name: "T" }] });
const seeds: Seeds = seedsFrom(card, cfg);
const noSleep = async () => {};
const ok = (body: unknown): HttpResponse => ({ status: 200, body: JSON.stringify(body), headers: {} });
const status = (s: number): HttpResponse => ({ status: s, body: "", headers: {} });
/** A fetcher answering from a table of url-substring → response; anything else is a 404. */
const fake = (table: Record<string, HttpResponse | ((url: string) => HttpResponse)>): HttpGet & { calls: string[] } => {
  const calls: string[] = [];
  const get = (async (url: string) => {
    calls.push(url);
    for (const [k, v] of Object.entries(table)) if (url.includes(k)) return typeof v === "function" ? v(url) : v;
    return status(404);
  }) as HttpGet & { calls: string[] };
  get.calls = calls;
  return get;
};
const base = (get: HttpGet, maxQueries = 50) => ({ seeds, max: 100, get, sleep: noSleep, maxQueries });
const long = "I keep rewriting the same proposal every week and Bonsai makes me start from a blank page every single time, it is painful.";

describe("gaps: seeds and helpers", () => {
  it("builds phrases from jobs, rivals (config first) and the category, without the product itself", () => {
    expect(seeds.rivals).toEqual(["Notion", "Bonsai", "PandaDoc"]);
    expect(seeds.phrases).toContain("is there a tool that write proposals faster");
    expect(seeds.phrases).toContain("Notion alternative");
    expect(seeds.phrases).toContain("best proposal for freelancers");
    expect(seeds.phrases.length).toBeLessThanOrEqual(40);
    expect(categoryCore("project management software for agencies")).toBe("project management for agencies");
  });
  it("evidence ids are stable and rivals are matched as words", () => {
    expect(evidenceId("hn", "u", "Text  here")).toBe(evidenceId("hn", "u", " text here "));
    expect(rivalIn("I left notion for this", ["Notion"])).toBe("Notion");
    expect(rivalIn("notional value", ["Notion"])).toBeUndefined();
    expect(isoDate(1700000000)).toBe("2023-11-14");
    expect(isoDate("2026-11-02T10:00:00Z")).toBe("2026-11-02");
    expect(isoDate("junk")).toBeUndefined();
    expect(clip("a ".repeat(400), 20).length).toBe(20);
  });
});

describe("gaps: collectors on fixtures", () => {
  it("hn: parses stories and comments, dedups, links the item", async () => {
    const get = fake({ "hn.algolia.com": ok({ hits: [{ objectID: "1", comment_text: `<p>${long}</p>`, author: "a", created_at: "2026-10-01T00:00:00Z", points: 12 }, { objectID: "1", comment_text: long }, { objectID: "2", title: "short" }] }) });
    const r = await collectHn(base(get, 2));
    expect(r.status).toBe("ok");
    expect(r.items).toHaveLength(1);
    expect(r.items[0]).toMatchObject({ source: "hn", url: "https://news.ycombinator.com/item?id=1", date: "2026-10-01", rival: "Bonsai", weight: 12 });
    expect(r.queries).toBe(2);
  });
  it("stackexchange: reads both sites, strips HTML, honours backoff", async () => {
    let slept = 0;
    const get = fake({ "site=softwarerecs": ok({ items: [{ title: "Tool to write proposals?", body: `<p>${long}</p>`, link: "https://softwarerecs.stackexchange.com/q/1", owner: { display_name: "u" }, creation_date: 1760000000, score: 3 }], backoff: 2 }), "site=stackoverflow": ok({ items: [] }) });
    const r = await collectStackExchange({ ...base(get, 2), sleep: async (ms) => void (slept += ms) });
    expect(r.status).toBe("ok");
    expect(r.items[0].text).not.toContain("<p>");
    expect(r.items[0].title).toBe("Tool to write proposals?");
    expect(slept).toBeGreaterThanOrEqual(2000);
  });
  it("github: rivals first, skips pull requests, rate limit = blocked and stops", async () => {
    const get = fake({ "api.github.com": ok({ items: [{ title: "Export fails", body: long, html_url: "https://github.com/x/y/issues/1", user: { login: "u" }, created_at: "2026-12-01T00:00:00Z", reactions: { total_count: 4 } }, { title: "PR", body: long, html_url: "https://github.com/x/y/pull/2", pull_request: {} }] }) });
    const r = await collectGithub(base(get, 3));
    expect(r.items).toHaveLength(1);
    expect(get.calls[0]).toContain(encodeURIComponent('"Notion" is:issue'));
    const limited = fake({ "api.github.com": status(403) });
    const b = await collectGithub(base(limited, 5));
    expect(b.status).toBe("blocked");
    expect(b.queries).toBe(1);
  });
  it("reddit: parses posts, blocked twice = blocked", async () => {
    const get = fake({ "reddit.com/search.json": ok({ data: { children: [{ data: { title: "Proposals take forever", selftext: long, permalink: "/r/freelance/comments/1/x/", author: "u", created_utc: 1764000000, score: 20, subreddit: "freelance" } }] } }) });
    const r = await collectReddit(base(get, 1));
    expect(r.items[0]).toMatchObject({ source: "reddit", title: "r/freelance", url: "https://www.reddit.com/r/freelance/comments/1/x/" });
    const b = await collectReddit(base(fake({ "reddit.com": status(429) }), 6));
    expect(b.status).toBe("blocked");
    expect(b.queries).toBe(2);
    const scoped = fake({ "reddit.com/r/freelance/search.json": ok({ data: { children: [] } }) });
    await collectReddit({ ...base(scoped, 1), communities: ["r/freelance"] });
    expect(scoped.calls[0]).toContain("/r/freelance/search.json?restrict_sr=1");
  });
  it("appstore: keeps 1–3 star reviews only; no apps = empty with a note", async () => {
    const entry = (rating: string, text: string, id: string) => ({ author: { name: { label: "u" } }, title: { label: "Meh" }, content: { label: text }, "im:rating": { label: rating }, updated: { label: "2026-11-20T00:00:00-07:00" }, id: { label: id } });
    const get = fake({ "itunes.apple.com": ok({ feed: { entry: [entry("2", long, "1"), entry("5", long, "2")] } }) });
    const r = await collectAppStore({ ...base(get, 1), apps: [{ name: "Bonsai", appStoreId: "123" }] });
    expect(r.items).toHaveLength(1);
    expect(r.items[0]).toMatchObject({ rival: "Bonsai", weight: 2, title: "Bonsai review, 2★", date: "2026-11-20" });
    const none = await collectAppStore({ ...base(get), apps: [] });
    expect(none.status).toBe("empty");
    expect(none.note).toMatch(/rivalApps/);
  });
  it("suggest: one item per suggestion, undated, skips the query itself", async () => {
    const get = fake({ suggestqueries: (url) => ok([decodeURIComponent(url.split("q=")[1]), ["proposal software problem", "proposal software problem with notion", decodeURIComponent(url.split("q=")[1])]]) });
    const r = await collectSuggest(base(get, 1));
    expect(r.items.map((i) => i.text)).toEqual(["proposal software problem", "proposal software problem with notion"]);
    expect(r.items[0].date).toBeUndefined();
    expect(r.items[1].rival).toBe("Notion");
  });
  it("collectAll: runs the chosen sources serially, dedups across sources, reports every status", async () => {
    const get = fake({ "hn.algolia.com": ok({ hits: [{ objectID: "9", comment_text: long }] }), suggestqueries: status(503) });
    const r = await collectAll(seeds, cfg, { sources: ["hn", "suggest", "appstore"], get, sleep: noSleep, maxPerSource: 10 });
    expect(r.results.map((x) => `${x.source}:${x.status}`)).toEqual(["hn:ok", "suggest:blocked", "appstore:empty"]);
    expect(r.items).toHaveLength(1);
    const md = renderSources(r.results);
    expect(md).toContain("| hn | ok | 1 |");
    expect(md).toContain("**blocked**");
    expect(pickSources(undefined, cfg)).toEqual(["hn", "stackexchange", "github", "reddit", "appstore", "suggest"]);
    expect(() => pickSources(["hn", "twitter"])).toThrow(/Unknown source/);
  });
});

describe("gaps: evidence store", () => {
  it("migration 3 creates gtm_evidence; insert-or-ignore never double counts", () => {
    const db = openMemoryDb();
    expect(schemaVersion(db)).toBe(3);
    const items = [{ id: "a", source: "hn" as const, url: "u1", text: long, seed: "s", date: "2026-10-01" }, { id: "b", source: "suggest" as const, url: "u2", text: "proposal software problem", seed: "s" }];
    expect(storeEvidence(db, "2026-12-30", items)).toEqual({ added: 2, existing: 0 });
    expect(storeEvidence(db, "2026-12-31", items)).toEqual({ added: 0, existing: 2 });
    expect(listEvidence(db, { source: "hn" })).toHaveLength(1);
    expect(listEvidence(db)[0].runDate).toBe("2026-12-30");
    expect(evidenceCounts(db)).toEqual({ total: 2, bySource: { hn: 1, suggest: 1 }, runs: 1 });
  });
});
