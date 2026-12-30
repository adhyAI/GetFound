/**
 * Review sites (G2, Capterra, Trustpilot, Product Hunt) and Reddit's web UI, read through the
 * GetFound Chrome profile at human pace: one tab, one site at a time, a pause between pages,
 * 1–3-star reviews first. These sites refuse scripts, so this is the only honest way to read
 * them; a login wall or captcha is reported as `blocked`, selectors that no longer match as
 * `selector_miss`, never as an empty result.
 *
 *   rival ─▶ productUrl({slug|domain}) or searchUrl({q}) → first productLink ─▶ review containers ─▶ Evidence
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import type { Page } from "playwright-core";
import type { Config } from "../../../config/schema.js";
import { homeDir } from "../../../config/load.js";
import { openChrome } from "../../../engines/browser/cdp.js";
import { mergeSelectors } from "../../../engines/browser/driver.js";
import { debug } from "../../../logs.js";
import { CHROME_SOURCES, clip, evidenceId, isoDate, rivalIn, type CollectorResult, type CollectorStatus, type Evidence, type Seeds, type SourceId } from "../types.js";
import DEFAULT_REVIEW_SELECTORS from "./review-selectors.json" with { type: "json" };

export type ReviewSite = (typeof CHROME_SOURCES)[number] | "reddit";
export interface SiteSelectors {
  productUrl: string[];
  searchUrl: string[];
  productLink: string[];
  review: string[];
  text: string[];
  title: string[];
  rating: string[];
  date: string[];
  author: string[];
  link?: string[];
  next: string[];
  loginWall: string[];
}
export type ReviewSelectorMap = Record<string, SiteSelectors>;

export const reviewSelectorsOverrideFile = () => path.join(homeDir(), "review-selectors.json");
export const reviewSelectorsFile = () => fileURLToPath(new URL("./review-selectors.json", import.meta.url));

let cached: { map: ReviewSelectorMap; overridden: string[] } | null = null;
export function loadReviewSelectors(): { map: ReviewSelectorMap; overridden: string[] } {
  if (cached) return cached;
  const base = DEFAULT_REVIEW_SELECTORS as unknown as ReviewSelectorMap;
  const file = reviewSelectorsOverrideFile();
  let map = base,
    overridden: string[] = [];
  if (fs.existsSync(file)) {
    try {
      const o = JSON.parse(fs.readFileSync(file, "utf8"));
      map = mergeSelectors(base as any, o) as unknown as ReviewSelectorMap;
      overridden = Object.keys(o).filter((k) => !k.startsWith("_"));
    } catch (err) {
      console.warn(`! ignoring ${file}: ${(err as Error).message.split("\n")[0]}`);
      debug("gaps", `malformed override ${file}`, err);
    }
  }
  cached = { map, overridden };
  return cached;
}

/** "PandaDoc" → "pandadoc"; "Chili Piper" → "chili-piper". */
export const slugFor = (name: string) => name.toLowerCase().replace(/&/g, "and").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
/** A rival's domain from the config, else the plain guess. */
export const domainFor = (name: string, cfg?: Config) => cfg?.competitors.find((c) => c.name.toLowerCase() === name.toLowerCase())?.domains[0]?.replace(/^www\./, "") || `${slugFor(name).replace(/-/g, "")}.com`;

/** "4.5 out of 5 stars", "Rated 2 out of 5", "stars-7" (G2: 7 = 3.5), "3" → number or undefined. */
export function parseRating(s: string | undefined | null): number | undefined {
  if (!s) return undefined;
  const g2 = /stars-(\d+)/.exec(s);
  if (g2) return Number(g2[1]) / 2;
  const m = /(\d+(?:[.,]\d+)?)\s*(?:out of|\/|stars?|★)/i.exec(s) ?? /^\s*(\d(?:[.,]\d)?)\s*$/.exec(s);
  if (!m) return undefined;
  const n = Number(m[1].replace(",", "."));
  return Number.isFinite(n) && n >= 0 && n <= 5 ? n : undefined;
}

const WALL_TITLE = /access denied|just a moment|attention required|verify you are human|are you a human|security check|captcha|blocked/i;
const WALL_URL = /captcha|challenge|\/login\b|\/signin\b|\/sorry\//i;
/** Pure: a wall, judging from url, title and a few body signals. */
export function looksBlocked(url: string, title: string, bodyText: string): boolean {
  return WALL_URL.test(url) || WALL_TITLE.test(title) || /verify you are human|enable javascript and cookies to continue|request blocked|access denied/i.test(bodyText.slice(0, 4000));
}

export interface RawReview {
  text: string;
  title?: string;
  rating?: string;
  date?: string;
  author?: string;
  link?: string;
}

const COMPLAINT = /\b(dislike|hate|frustrat|annoy|bug|broken|can'?t|cannot|couldn'?t|doesn'?t|don'?t|didn'?t|won'?t|not work|stopped|expensive|overpriced|pricey|support|cancel|refund|missing|lack|wish|unfortunately|worst|terrible|awful|poor|slow|crash|fail|issue|problem|disappoint|confusing|difficult|hard to|impossible|glitch|downgrade|limited|limitation|no way to|never|pain|painful|tedious|manual|waste|wasting|hours|clunky|outdated|buggy|unreliable|unresponsive)\b/i;
/** Does a review text complain? Used when the star rating cannot be read, so praise never counts as pain. */
export const hasComplaint = (text: string) => COMPLAINT.test(text);

/**
 * Map a scraped review to evidence. 1–3 stars when a rating is readable; when it is not, only
 * texts that complain (praise is not evidence of a gap). Reddit posts are kept as they are.
 * Review ids ignore the page URL: sites repeat the same review across pages and layouts.
 */
export function toEvidence(raw: RawReview, site: ReviewSite, pageUrl: string, rival: string | undefined, seed: string, rivals: string[]): Evidence | null {
  const text = clip(`${raw.title ? raw.title + ". " : ""}${raw.text}`);
  if (text.length < 40) return null;
  const rating = parseRating(raw.rating);
  if (rating !== undefined && rating > 3) return null;
  if (rating === undefined && site !== "reddit" && !hasComplaint(text)) return null;
  const url = raw.link ? new URL(raw.link, pageUrl).toString() : pageUrl;
  return { id: evidenceId(site, site === "reddit" ? url : "", text), source: site as SourceId, url, author: raw.author?.trim() || undefined, date: isoDate(raw.date), text, title: rival && site !== "reddit" ? `${rival} review${rating !== undefined ? `, ${rating}★` : ""}` : raw.title?.trim() || undefined, weight: rating, rival: rival ?? rivalIn(text, rivals), seed };
}

/** Runs in the page: read every review container with the selector lists. */
async function extractReviews(page: Page, sel: SiteSelectors): Promise<{ matched: boolean; reviews: RawReview[] }> {
  return page.evaluate(
    ({ sel }) => {
      const doc = (globalThis as any).document;
      const read = (root: any, specs: string[]): string | undefined => {
        for (const spec of specs) {
          if (spec.startsWith("@")) {
            const v = root.getAttribute(spec.slice(1));
            if (v) return v;
            continue;
          }
          const [css, attr] = spec.split("@");
          const el = root.querySelector(css);
          if (!el) continue;
          const v = attr ? el.getAttribute(attr) : el.textContent;
          if (v && String(v).trim()) return String(v).trim();
        }
        return undefined;
      };
      let nodes: any[] = [];
      for (const s of sel.review) {
        nodes = [...doc.querySelectorAll(s)];
        if (nodes.length) break;
      }
      const reviews = nodes
        .map((n) => ({ text: read(n, sel.text) ?? "", title: read(n, sel.title), rating: read(n, sel.rating), date: read(n, sel.date), author: read(n, sel.author), link: sel.link ? read(n, sel.link) : undefined }))
        .filter((r) => r.text);
      return { matched: nodes.length > 0, reviews };
    },
    { sel },
  );
}

async function pageState(page: Page): Promise<{ url: string; title: string; body: string }> {
  return { url: page.url(), title: await page.title().catch(() => ""), body: await page.evaluate(() => (globalThis as any).document.body?.innerText?.slice(0, 4000) ?? "").catch(() => "") };
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
/** Human pace between page loads. */
const PACE_MS = [2500, 4500];
const pace = () => sleep(PACE_MS[0] + Math.random() * (PACE_MS[1] - PACE_MS[0]));

export interface ReviewReaderOptions {
  sites?: ReviewSite[];
  /** Most pages per rival per site. */
  maxPages?: number;
  maxItems?: number;
  onProgress?: (m: string) => void;
  /** Injected for tests: drives the page visits instead of Chrome. */
  visit?: (url: string) => Promise<{ state: { url: string; title: string; body: string }; extracted: { matched: boolean; reviews: RawReview[] }; productLinks: string[]; next?: string }>;
}

async function visitWithChrome(page: Page, sel: SiteSelectors, url: string) {
  await page.goto(url, { waitUntil: "domcontentloaded", timeout: 45000 });
  await page.waitForLoadState("networkidle", { timeout: 15000 }).catch(() => {});
  await sleep(800);
  const state = await pageState(page);
  const extracted = await extractReviews(page, sel).catch(() => ({ matched: false, reviews: [] }));
  const productLinks = sel.productLink.length ? await page.evaluate((sels: string[]) => { const doc = (globalThis as any).document; for (const s of sels) { const a = [...doc.querySelectorAll(s)].map((x: any) => x.href).filter(Boolean); if (a.length) return a.slice(0, 5); } return []; }, sel.productLink).catch(() => []) : [];
  const next = sel.next.length ? await page.evaluate((sels: string[]) => { const doc = (globalThis as any).document; for (const s of sels) { const a = doc.querySelector(s); if (a?.href) return a.href as string; } return undefined; }, sel.next).catch(() => undefined) : undefined;
  return { state, extracted, productLinks, next };
}

/** Read one site for every rival. Pure given `visit`; Chrome supplies `visit` in collectReviews. */
export async function readSite(site: ReviewSite, seeds: Seeds, cfg: Config | undefined, sel: SiteSelectors, visit: NonNullable<ReviewReaderOptions["visit"]>, o: { maxPages: number; maxItems: number; onProgress?: (m: string) => void }): Promise<CollectorResult> {
  const items: Evidence[] = [];
  const seen = new Set<string>();
  let queries = 0,
    blocked = 0,
    misses = 0,
    pagesOk = 0,
    unrated = 0,
    undated = 0,
    total = 0;
  const errors: string[] = [];
  const targets: { rival?: string; seed: string; startUrl: string }[] = [];
  if (site === "reddit") for (const q of [...seeds.questions.slice(0, 6), ...seeds.phrases.slice(0, 6)]) targets.push({ seed: q, startUrl: sel.searchUrl[0].replace("{q}", encodeURIComponent(q)) });
  else
    for (const r of seeds.rivals) {
      const direct = sel.productUrl[0]?.replace("{slug}", slugFor(r)).replace("{domain}", domainFor(r, cfg));
      targets.push({ rival: r, seed: r, startUrl: direct || sel.searchUrl[0].replace("{q}", encodeURIComponent(r)) });
    }
  if (!targets.length) return { source: site as SourceId, status: "empty", items, queries, note: "no rivals known (add competitors to the config or let the product card name them)" };

  for (const t of targets) {
    if (items.length >= o.maxItems) break;
    let url: string | undefined = t.startUrl;
    let triedSearch = !sel.productUrl.length; // started on the search page already
    let followed = false;
    for (let p = 0; url && p < o.maxPages; p++) {
      o.onProgress?.(`${site}: ${t.rival ?? t.seed} page ${p + 1}`);
      let v: Awaited<ReturnType<typeof visit>>;
      try {
        v = await visit(url);
      } catch (e) {
        errors.push(`${(e as Error).message.split("\n")[0]}`);
        break;
      }
      queries++;
      if (looksBlocked(v.state.url, v.state.title, v.state.body)) {
        blocked++;
        break;
      }
      if (!v.extracted.matched) {
        // A search page: follow its first product link once.
        if (v.productLinks.length && !followed) {
          followed = true;
          url = v.productLinks[0];
          p--;
          continue;
        }
        // The slug guess missed: try the site's search once.
        if (!triedSearch && sel.searchUrl[0] && t.rival) {
          triedSearch = true;
          url = sel.searchUrl[0].replace("{q}", encodeURIComponent(t.rival));
          p--;
          continue;
        }
        misses++;
        break;
      }
      pagesOk++;
      for (const raw of v.extracted.reviews) {
        if (raw.rating === undefined) unrated++;
        if (raw.date === undefined) undated++;
        total++;
        const e = toEvidence(raw, site, v.state.url, t.rival, t.seed, seeds.rivals);
        if (!e || seen.has(e.id)) continue;
        seen.add(e.id);
        items.push(e);
      }
      url = v.next;
    }
  }
  let status: CollectorStatus = items.length ? "ok" : "empty";
  let note: string | undefined;
  if (!items.length) {
    if (blocked && blocked >= Math.ceil(queries / 2)) (status = "blocked"), (note = `login wall or captcha on ${blocked} of ${queries} pages (open the GetFound Chrome profile and pass it once)`);
    else if (misses && !pagesOk) (status = "selector_miss"), (note = `pages loaded but no review container matched; update ${path.basename(reviewSelectorsFile())} (override: ${reviewSelectorsOverrideFile()})`);
    else if (errors.length && errors.length >= queries) (status = "error"), (note = errors[0]);
    else note = "no 1–3 star reviews found";
  } else {
    const parts: string[] = [];
    if (blocked) parts.push(`${blocked} pages blocked`);
    if (misses) parts.push(`${misses} pages without review containers`);
    if (total && unrated === total) parts.push("star ratings unreadable (kept complaints only)");
    if (total && undated === total) parts.push("dates unreadable");
    if (parts.length) note = parts.join(", ");
  }
  return { source: site as SourceId, status, items, queries, note };
}

/** Open the GetFound Chrome profile once and read every requested site. */
export async function collectReviews(seeds: Seeds, cfg: Config, o: ReviewReaderOptions = {}): Promise<{ results: CollectorResult[]; items: Evidence[] }> {
  const sites = o.sites ?? [...CHROME_SOURCES];
  const { map, overridden } = loadReviewSelectors();
  const results: CollectorResult[] = [];
  const items: Evidence[] = [];
  const seen = new Set<string>();
  const chrome = o.visit ? null : await openChrome(cfg);
  const page = chrome ? await chrome.context.newPage() : null;
  try {
    for (const site of sites) {
      const sel = map[site];
      if (!sel) {
        results.push({ source: site as SourceId, status: "error", items: [], queries: 0, note: "no selectors for this site" });
        continue;
      }
      const visit = o.visit ?? (async (url: string) => { const v = await visitWithChrome(page!, sel, url); await pace(); return v; });
      let r: CollectorResult;
      try {
        r = await readSite(site, seeds, cfg, sel, visit, { maxPages: o.maxPages ?? 2, maxItems: o.maxItems ?? 80, onProgress: o.onProgress });
      } catch (e) {
        r = { source: site as SourceId, status: "error", items: [], queries: 0, note: `${(e as Error).name}: ${(e as Error).message}`.slice(0, 300) };
      }
      if (overridden.includes(site)) r.note = `${r.note ? r.note + "; " : ""}selectors overridden`;
      for (const it of r.items) {
        if (seen.has(it.id)) continue;
        seen.add(it.id);
        items.push(it);
      }
      results.push(r);
      o.onProgress?.(`${site}: ${r.status}${r.items.length ? `, ${r.items.length} items` : ""}${r.note ? ` (${r.note})` : ""}`);
    }
  } finally {
    await page?.close().catch(() => {});
    await chrome?.close();
  }
  return { results, items };
}
