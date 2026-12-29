import { describe, expect, it } from "vitest";
import { rankQuestions } from "../src/gtm/questions.js";
import { abRead, abSize, erf } from "../src/gtm/ab.js";
import { searchPerformance } from "../src/gtm/performance.js";
import { checkArticle } from "../src/gtm/article-check.js";
import { parsePage, Robots } from "../src/gtm/html.js";
import { checkHtml } from "../src/gtm/page-check.js";
import { siteAudit } from "../src/gtm/site-audit.js";
import { trackedLink } from "../src/gtm/links.js";
import { parseCsv } from "../src/gtm/csv.js";
import { openMemoryDb } from "../src/db/db.js";
import { addLog, deskApprove, deskQueue, deskSetStatus, lessons, listLog } from "../src/gtm/log.js";

describe("question ranking", () => {
  it("doubles fit, skips low fit or no proof, puts writes first", () => {
    const r = rankQuestions([
      { question: "popular but off-target", fit: 2, proof: 5, win: 5, demand: 5 },
      { question: "our buyer, something original", fit: 5, proof: 4, win: 3, demand: null },
      { question: "our buyer, nothing to add", fit: 5, proof: 1, win: 5, demand: 4 },
    ]);
    expect(r[0].question).toBe("our buyer, something original");
    expect(r[0].score).toBe(Math.round((100 * (10 + 4 + 3)) / 20));
    expect(r[0].verdict).toBe("write");
    expect(r.find((x) => x.question.startsWith("popular"))!.why).toBe("fit under 3");
    expect(r.find((x) => x.question.endsWith("nothing to add"))!.why).toBe("nothing original yet");
    expect(() => rankQuestions([{ question: "bad", fit: 7, proof: 1, win: 1 }])).toThrow(/0 to 5/);
  });
});

describe("A/B", () => {
  it("matches the textbook sample size and reads results honestly", () => {
    expect(abSize(0.02, 0.03)).toBe(3823);
    expect(Math.abs(erf(1) - 0.8427007929)).toBeLessThan(2e-7);
    const r = abRead(1200, 24, 1180, 41);
    expect(r.verdict).toBe("proven");
    expect(r.ahead).toBe("B");
    expect(r.p).toBeLessThan(0.05);
    expect(abRead(100, 2, 100, 4).verdict).toBe("hint_only");
    expect(abRead(1000, 50, 1000, 55).verdict).toBe("not_proven");
  });
});

describe("search performance buckets", () => {
  const now = "Top pages,Clicks,Impressions,CTR,Position\n/close,20,1000,2%,7.2\n/weak,2,500,0.4%,22\n/seen,5,2000,0.25%,2.1\n/working,120,1500,8%,1.8\n/early,0,20,0%,30\n/falling,3,200,1.5%,9";
  const before = "Top pages,Clicks,Impressions,CTR,Position\n/falling,30,1000,3%,5\n/gone,15,400,3.75%,6";
  it("sorts pages into actions and notices pages that disappeared", () => {
    const r = searchPerformance(now, before);
    const keys = (b: keyof typeof r.buckets) => r.buckets[b].map((x) => x.key);
    expect(keys("Close: improve first")).toEqual(["/close"]);
    expect(keys("Relevant but weak: add proof and links")).toEqual(["/weak"]);
    expect(keys("Seen but not clicked: fix the title or offer")).toEqual(["/seen"]);
    expect(keys("Working: leave alone")).toEqual(["/working"]);
    expect(keys("Too early to judge")).toEqual(["/early"]);
    expect(keys("Falling: refresh").sort()).toEqual(["/falling", "/gone"]);
    expect(r.totals.clicks).toBe(150);
    expect(r.totals.impressionsBefore).toBe(1400);
  });
});

describe("article check", () => {
  const good = `---
title: How much does shift software cost for a 10-person cafe?
description: Published prices from eight shift-scheduling tools for a ten-person cafe, checked in December 2026, with what each plan leaves out.
slug: shift-software-cost-cafe
author: Jane Doe
published: 2026-12-20
updated: 2026-12-20
question: How much does shift software cost for a small cafe?
sources_checked: 2026-12-20
---
# How much does shift software cost for a 10-person cafe?

For ten people you will pay between $20 and $45 a month on the published plans we collected in December 2026; the cheapest tools drop time-off requests, and the dearest add payroll export you may not need.

## What we collected

We collected eight [published price pages](https://example.org/prices) on 20 December 2026. Prices are per month, billed monthly.

| Tool | Price for 10 | Time off | Source |
| --- | --- | --- | --- |
| A | $20 | No | [A pricing](https://a.example/pricing) |
| B | $45 | Yes | [B pricing](https://b.example/pricing) |

## Who should not follow this

Teams over 50 people pay per location, so see our [enterprise guide](/guides/enterprise) and the [payroll guide](/guides/payroll).

![Table of eight tools' monthly prices for ten staff](prices.webp)
`;
  it("passes a well-formed article and flags the mechanical faults", () => {
    const ok = checkArticle(good, "oursite.com");
    expect(ok.fix).toEqual([]);
    expect(ok.ready).toBe(true);
    const bad = checkArticle("No front matter here — game-changer. Click [here](https://x.y).\n\n45% of users agree.\n\n| a | | b |\n", "");
    expect(bad.ready).toBe(false);
    expect(bad.fix.join("\n")).toMatch(/front matter/i);
    expect(bad.fix.join("\n")).toMatch(/em dash/);
    expect(bad.fix.join("\n")).toMatch(/Filler wording: game-changer/);
    expect(bad.fix.join("\n")).toMatch(/Link words say nothing/);
    expect(bad.fix.join("\n")).toMatch(/empty cell/);
    expect(bad.look.join("\n")).toMatch(/Number without a link/);
  });
});

describe("HTML parsing and page check", () => {
  const html = `<!doctype html><html><head><title>Best shift tools for cafes</title>
  <meta name="description" content="We compared eight shift-scheduling tools for small cafes on price, time off and payroll export, with prices checked in December 2026.">
  <link rel="canonical" href="https://site.test/guide">
  <script type="application/ld+json">{"@type":"Article","author":{"@type":"Person","name":"J"},"datePublished":"2026-12-20"}</script>
  </head><body><nav><a href="/">Home</a> navigation words that should not count</nav>
  <h1>Best shift tools for cafes</h1>
  <p>Eight tools compared on price, time off and payroll export.</p>
  <h2>Overview</h2><p>Vague heading above.</p>
  <h2>Prices for ten people</h2><p>Prices run from $20 to $45 a month. <a href="https://a.example/p">A pricing</a></p>
  <table><tr><td>A</td><td>$20</td></tr></table>
  <img src="x.png"><img src="y.png" alt="chart">
  <a href="/guides/other">Other guide</a>
  <footer>footer words</footer></body></html>`;
  it("extracts what the audit needs and skips nav/footer", () => {
    const p = parsePage(html, "https://site.test/guide");
    expect(p.title).toBe("Best shift tools for cafes");
    expect(p.canonical).toBe("https://site.test/guide");
    expect(p.h1).toBe(1);
    expect(p.h2).toBe(2);
    expect(p.tables).toBe(1);
    expect(p.images).toBe(2);
    expect(p.imagesWithoutAlt).toBe(1);
    expect(p.jsonLdTypes).toEqual(["Article"]);
    expect(p.dated).toBe(true);
    expect(p.author).toBe(true);
    expect(p.text).not.toMatch(/navigation words|footer words/);
    expect(p.links.filter((l) => l.internal).map((l) => l.href)).toEqual(["https://site.test/guides/other"]);
    expect(p.links.filter((l) => !l.internal)).toHaveLength(1);
    expect(p.headings[1].text).toBe("Overview");
    expect(p.headings[2].body).toMatch(/\$20 to \$45/);
  });
  it("flags vague headings and thin text in the lift gate", () => {
    const r = checkHtml(html, "https://site.test/guide");
    expect(r.lifted.join("\n")).toMatch(/vague heading: "Overview"/);
    expect(r.fetched.join("\n")).toMatch(/only \d+ words under headings/);
    expect(r.chosenNotes).toEqual([]);
  });
  it("reads robots.txt with longest-match rules per agent", () => {
    const r = new Robots("User-agent: *\nDisallow: /private\nAllow: /private/ok\n\nUser-agent: PerplexityBot\nDisallow: /\n");
    expect(r.canFetch("Googlebot", "/guide")).toBe(true);
    expect(r.canFetch("Googlebot", "/private/x")).toBe(false);
    expect(r.canFetch("Googlebot", "/private/ok/page")).toBe(true);
    expect(r.canFetch("PerplexityBot", "/guide")).toBe(false);
  });
});

describe("site audit on a fake site", () => {
  const site: Record<string, { status?: number; body: string; redirect?: string }> = {
    "https://s.test/robots.txt": { body: "User-agent: *\nDisallow:\nUser-agent: OAI-SearchBot\nDisallow: /\nSitemap: https://s.test/sitemap.xml" },
    "https://s.test/sitemap.xml": { body: `<urlset><url><loc>https://s.test/</loc><lastmod>2026-12-01</lastmod></url><url><loc>https://s.test/a</loc><lastmod>2026-11-01</lastmod></url><url><loc>https://s.test/b</loc></url><url><loc>https://www.s.test/c</loc></url><url><loc>https://s.test/dead</loc></url></urlset>` },
    "https://s.test/": { body: `<html><head><title>Home</title><meta name="description" content="Same description everywhere"><link rel="canonical" href="https://s.test/"></head><body><h1>Shift tools for cafes</h1><p>${"word ".repeat(300)}</p><a href="/a">a</a><a href="/b">b</a><a href="/c">c</a><a href="https://x.test">src</a></body></html>` },
    "https://s.test/a": { body: `<html><head><title>A</title><meta name="description" content="Same description everywhere"><link rel="canonical" href="https://s.test/"></head><body><h1>A</h1><p>${"word ".repeat(300)}</p><a href="https://x.test">src</a></body></html>` },
    "https://s.test/b": { body: `<html><head><title>B</title><meta name="description" content="Same description everywhere"><meta name="robots" content="noindex"></head><body><h1>B</h1><p>short</p></body></html>` },
    "https://s.test/c": { body: `<html><head><title>C</title></head><body><div id="app"></div></body></html>` },
    "https://s.test/dead": { status: 404, body: "" },
  };
  const fetcher = async (url: string) => {
    const e = site[url];
    return e ? { status: e.status ?? 200, url, redirected: false, xRobots: "", body: e.body } : { status: 404, url, redirected: false, xRobots: "", body: "" };
  };
  it("finds the structural problems and ranks them by level", async () => {
    const r = await siteAudit("https://s.test", { fetcher, max: 10 });
    expect(r.sitemapFound).toBe(true);
    expect(r.sitemapUrls).toBe(5);
    expect(r.robotsBlocksAiCrawlers).toEqual(["OAI-SearchBot"]);
    expect(r.hostMismatch.sitemap).toBe(1);
    expect(r.wholeSitemap.notOk.n).toBe(1);
    expect(r.wholeSitemap.canonicalIsHome.examples).toEqual(["/a"]);
    expect(r.problems.noindex.examples).toEqual(["/b"]);
    expect(r.problems.emptyWithoutJs.examples).toEqual(["/c"]);
    expect(r.duplicates.description[0].n).toBe(3);
    expect(r.issues[0].level).toBe(1);
    const levels = r.issues.map((i) => i.level);
    expect([...levels].sort((a, b) => a - b)).toEqual(levels);
    expect(r.issues.some((i) => i.problem.includes("blocks search or AI crawlers"))).toBe(true);
    expect(r.homepage.h1).toEqual(["Shift tools for cafes"]);
  });
});

describe("tracked links", () => {
  it("builds utm codes and the partner sub-id from the same code", () => {
    const r = trackedLink({ pageUrl: "https://me.test/shift", product: "Acme PM", angle: "TLS", format: "post", version: "a", source: "LinkedIn", date: new Date(2026, 11, 29), affiliateUrl: "https://partner.test/r/123?x=1" });
    expect(r.utmCampaign).toBe("acmepm-2026-12");
    expect(r.utmContent).toBe("tls-post-a-1229");
    expect(r.pageLink).toBe("https://me.test/shift?utm_source=linkedin&utm_medium=social&utm_campaign=acmepm-2026-12&utm_content=tls-post-a-1229");
    expect(r.affiliateLink).toBe("https://partner.test/r/123?x=1&sid1=tls-post-a-1229");
  });
});

describe("csv", () => {
  it("handles quotes, embedded commas and newlines", () => {
    expect(parseCsv('a,b\n"x, y","line1\nline2"\n"q""uote",z\n')).toEqual([["a", "b"], ["x, y", "line1\nline2"], ['q"uote', "z"]]);
  });
});

describe("growth log and desk", () => {
  it("adds and lists rows, keeps lessons by kind, and lets only the owner approve", () => {
    const db = openMemoryDb();
    addLog(db, "lessons", { kind: "hint", text: "Questions beat links on LinkedIn", audience: "bookkeepers" });
    addLog(db, "lessons", { kind: "rule", text: "Disclose first" });
    expect(() => addLog(db, "lessons", { text: "no kind is fine" })).not.toThrow();
    expect(() => addLog(db, "lessons", { kind: "maybe", text: "x" })).toThrow(/kind/);
    expect(lessons(db, "rule")).toHaveLength(1);
    expect(listLog(db, "lessons")).toHaveLength(3);
    expect(listLog(db, "lessons", { where: { audience: "Bookkeepers" } })).toHaveLength(1);
    const id = deskQueue(db, { title: "What does it cost?", reader: "Owner", body_md: "..." });
    expect(id).toBe("what-does-it-cost");
    expect(deskQueue(db, { title: "What does it cost?", reader: "PM" })).toBe("what-does-it-cost-2");
    expect(() => deskSetStatus(db, id, "approved")).toThrow(/Only the owner/);
    expect(() => deskSetStatus(db, id, "published", { url: "https://x" })).toThrow(/not approved/);
    deskSetStatus(db, id, "changes", { note: "add the price table" });
    deskApprove(db, id);
    deskSetStatus(db, id, "published", { url: "https://x/y" });
    const rows = db.prepare("SELECT status, url FROM desk_articles WHERE id = ?").get(id) as any;
    expect(rows.status).toBe("published");
    expect(rows.url).toBe("https://x/y");
  });
});
