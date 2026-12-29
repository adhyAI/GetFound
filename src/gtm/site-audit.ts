/**
 * Site audit: what stops buyers, search engines and AI crawlers from finding, reading and
 * trusting a site. Reads robots.txt and the sitemap, checks the status and canonical of every
 * sitemap URL, reads a sample in depth, and ranks problems in the order that matters
 * (reachable → one address → indexed → readable → distinct → useful → convincing).
 * It changes nothing on the site.
 */
import { bareHost, httpFetcher, mapLimit, parsePage, safeUrl, type Fetcher, type PageInfo } from "./html.js";

export interface AuditOptions {
  /** Pages to read in depth (default 60). */
  max?: number;
  /** Sitemap URLs to status-check (default 1000). */
  maxAll?: number;
  fetcher?: Fetcher;
  /** Fetcher for the in-depth sample only (e.g. rendered through Chrome); robots, sitemaps and status checks use `fetcher`. */
  deepFetcher?: Fetcher;
  onProgress?: (msg: string) => void;
}

export interface Tally {
  n: number;
  examples: string[];
}

export interface AuditIssue {
  level: 1 | 2 | 3 | 4 | 5 | 6 | 7;
  levelName: string;
  problem: string;
  count: number;
  examples: string[];
  why: string;
  fix: string;
}

export interface AuditReport {
  site: string;
  checked: string;
  robotsStatus: number;
  robotsBlocksAiCrawlers: string[];
  sitemapsDeclared: string[];
  sitemapFound: boolean;
  sitemapUrls: number;
  hostMismatch: { sitemap: number; canonical: Tally };
  sections: Record<string, number>;
  newest: string | null;
  oldest: string | null;
  distinctDates: number;
  wholeSitemap: { checked: number; notOk: Tally; canonicalIsHome: Tally; canonicalOtherPage: Tally };
  sampled: number;
  problems: Record<string, Tally>;
  duplicates: { title: Dup[]; description: Dup[]; opening: Dup[] };
  answerReady: { withTable: Tally; dated: Tally; withAuthor: Tally; withImages: Tally };
  schema: Record<string, number>;
  homepage: { title: string; description: string; h1: string[]; text: string };
  sample: { path: string; status: number; words: number; h1: number; internalLinks: number; outboundLinks: number; title: string }[];
  issues: AuditIssue[];
  good: string[];
  notChecked: string[];
}

interface Dup {
  value: string;
  n: number;
  examples: string[];
}

interface DeepPage extends PageInfo {
  path: string;
  status: number;
  end: string;
  noindex: boolean;
  internalLinks: number;
  outboundLinks: number;
}

const AI_BOTS = ["OAI-SearchBot", "ChatGPT-User", "PerplexityBot", "Claude-SearchBot", "Googlebot", "Bingbot"];

export async function siteAudit(siteUrl: string, opts: AuditOptions = {}): Promise<AuditReport> {
  const get = opts.fetcher ?? httpFetcher;
  const say = opts.onProgress ?? (() => {});
  const MAX = opts.max ?? 60;
  const MAX_ALL = opts.maxAll ?? 1000;
  const start = safeUrl(/^https?:/i.test(siteUrl) ? siteUrl : `https://${siteUrl}`);
  if (!start) throw new Error(`Not a URL: ${siteUrl}`);
  const O = start.origin;
  const host = start.host;
  const local = (u: string | null | undefined): string | null => {
    if (!u) return null;
    const x = safeUrl(u.trim(), O);
    if (!x) return null;
    return bareHost(x.host) === bareHost(host) ? O + x.pathname + x.search : null;
  };

  say("robots.txt");
  const robots = await get(O + "/robots.txt");
  const declared = (robots.body.match(/^sitemap:\s*(\S+)/gim) || []).map((l) => l.replace(/^sitemap:\s*/i, "").trim());
  const robotsBlocksAiCrawlers: string[] = [];
  if (robots.status === 200) {
    const { Robots } = await import("./html.js");
    const rp = new Robots(robots.body);
    for (const b of AI_BOTS) if (!rp.canFetch(b, "/")) robotsBlocksAiCrawlers.push(b);
  }

  // Sitemaps (index files followed, at most 15 files).
  say("sitemap");
  const entries: { raw: string; mod: string; host: string }[] = [];
  let queue = (declared.length ? declared : [O + "/sitemap.xml"]).map((u) => (safeUrl(u, O)?.href ?? null)).filter((x): x is string => !!x);
  const seen = new Set<string>();
  let sitemapFound = false;
  while (queue.length && seen.size < 15) {
    const m = queue.shift()!;
    if (seen.has(m)) continue;
    seen.add(m);
    const x = await get(m);
    if (x.status !== 200 || !/<(urlset|sitemapindex)/i.test(x.body)) continue;
    sitemapFound = true;
    for (const sm of x.body.matchAll(/<sitemap>[\s\S]*?<loc>\s*([^<\s]+)\s*<\/loc>[\s\S]*?<\/sitemap>/gi)) queue.push(sm[1]);
    for (const u of x.body.matchAll(/<url>([\s\S]*?)<\/url>/gi)) {
      const loc = u[1].match(/<loc>\s*([^<\s]+)\s*<\/loc>/i)?.[1];
      if (!loc) continue;
      const mod = (u[1].match(/<lastmod>\s*([^<\s]+)\s*<\/lastmod>/i)?.[1] || "").slice(0, 10);
      entries.push({ raw: loc, mod, host: safeUrl(loc, O)?.host ?? "" });
    }
  }
  const notChecked: string[] = [];
  if (!sitemapFound) {
    // Fall back to the homepage's internal links so there is still something to read.
    say("no sitemap: crawling homepage links");
    const home = await get(O + "/");
    const info = parsePage(home.body, O + "/");
    for (const l of info.links) {
      const u = local(l.href);
      if (u && !entries.some((e) => local(e.raw) === u)) entries.push({ raw: u, mod: "", host });
    }
    notChecked.push("No sitemap was found, so the whole-site counts cover only pages linked from the homepage.");
  }

  const sec = (p: string) => "/" + (p.split("/")[1] || "");
  const groups: Record<string, string[]> = {};
  for (const e of entries) {
    const u = local(e.raw);
    if (!u) continue;
    const p = safeUrl(u)!.pathname;
    (groups[sec(p)] ||= []).push(u);
  }
  const pick: string[] = [O + "/"];
  let round = 0;
  while (pick.length < Math.min(MAX, entries.length + 1) && round < 500) {
    for (const g of Object.values(groups)) if (g[round] && pick.length < MAX && !pick.includes(g[round])) pick.push(g[round]);
    round++;
  }

  // Every sitemap address: status and canonical only.
  const all = Array.from(new Set(entries.map((e) => local(e.raw)).filter((x): x is string => !!x))).slice(0, MAX_ALL);
  say(`status check of ${all.length} addresses`);
  const light = await mapLimit(all, 8, async (u) => {
    const r = await get(u);
    const canon = r.status === 200 ? parsePage(r.body.slice(0, 200000), u).canonical : "";
    return { p: safeUrl(u)!.pathname, s: r.status, canon };
  });
  const path = (h: string) => (safeUrl(h, O)?.pathname ?? "").replace(/\/$/, "");
  const tallyL = (f: (z: (typeof light)[number]) => boolean): Tally => {
    const l = light.filter(f);
    return { n: l.length, examples: l.slice(0, 6).map((z) => z.p) };
  };

  // The sample, in depth.
  say(`reading ${pick.length} pages`);
  const deep = opts.deepFetcher ?? get;
  const pages: DeepPage[] = await mapLimit(pick, opts.deepFetcher ? 1 : 6, async (u) => {
    const r = await deep(u);
    const info = parsePage(r.body, u);
    return {
      ...info,
      path: safeUrl(u)!.pathname,
      status: r.status,
      end: r.redirected ? (safeUrl(r.url)?.pathname ?? "") : "",
      noindex: /noindex/i.test(info.robotsMeta + " " + r.xRobots),
      internalLinks: info.links.filter((l) => l.internal).length,
      outboundLinks: info.links.filter((l) => !l.internal).length,
    };
  });
  const ok = (z: DeepPage) => z.status === 200 && !z.noindex;
  const names = (f: (z: DeepPage) => boolean): Tally => {
    const l = pages.filter(f);
    return { n: l.length, examples: l.slice(0, 6).map((z) => z.path) };
  };
  const dup = (key: (z: DeepPage) => string): Dup[] => {
    const m: Record<string, string[]> = {};
    for (const z of pages) {
      const v = key(z);
      if (z.status === 200 && v) (m[v] ||= []).push(z.path);
    }
    return Object.entries(m)
      .filter(([, v]) => v.length > 1)
      .map(([v, l]) => ({ value: v.slice(0, 90), n: l.length, examples: l.slice(0, 5) }));
  };
  const mods = entries.map((e) => e.mod).filter(Boolean).sort();
  const home = pages[0];

  const problems: Record<string, Tally> = {
    notOk: names((z) => z.status !== 200),
    redirects: names((z) => !!z.end && z.end !== z.path),
    noindex: names((z) => z.noindex),
    noCanonical: names((z) => ok(z) && !z.canonical),
    canonicalElsewhere: names((z) => ok(z) && !!z.canonical && path(z.canonical) !== z.path.replace(/\/$/, "")),
    noTitle: names((z) => ok(z) && !z.title),
    noDescription: names((z) => ok(z) && !z.description),
    h1NotOne: names((z) => ok(z) && z.h1 !== 1),
    thinUnder250Words: names((z) => ok(z) && z.words < 250),
    emptyWithoutJs: names((z) => ok(z) && z.words < 40),
    imagesWithoutAlt: names((z) => z.imagesWithoutAlt > 0),
    noOutgoingSources: names((z) => ok(z) && z.outboundLinks === 0),
    fewInternalLinks: names((z) => ok(z) && z.internalLinks < 3),
    invalidJsonLd: names((z) => z.invalidJsonLd),
  };
  const duplicates = { title: dup((z) => z.title), description: dup((z) => z.description), opening: dup((z) => z.text.slice(0, 1500)) };
  const answerReady = {
    withTable: names((z) => z.tables > 0),
    dated: names((z) => ok(z) && z.dated),
    withAuthor: names((z) => ok(z) && z.author),
    withImages: names((z) => z.images > 0),
  };
  const schema: Record<string, number> = {};
  for (const z of pages) for (const t of z.jsonLdTypes) schema[t] = (schema[t] || 0) + 1;

  const report: AuditReport = {
    site: O,
    checked: new Date().toISOString().slice(0, 10),
    robotsStatus: robots.status,
    robotsBlocksAiCrawlers,
    sitemapsDeclared: declared,
    sitemapFound,
    sitemapUrls: entries.length,
    hostMismatch: { sitemap: entries.filter((e) => e.host && e.host !== host).length, canonical: names((z) => !!z.canonical && (safeUrl(z.canonical, O)?.host ?? host) !== host) },
    sections: Object.fromEntries(Object.entries(groups).map(([k, v]) => [k, v.length])),
    newest: mods.at(-1) || null,
    oldest: mods[0] || null,
    distinctDates: new Set(mods).size,
    wholeSitemap: {
      checked: light.length,
      notOk: tallyL((z) => z.s !== 200),
      canonicalIsHome: tallyL((z) => z.s === 200 && !!z.canon && !path(z.canon) && !!path(z.p)),
      canonicalOtherPage: tallyL((z) => z.s === 200 && !!z.canon && !!path(z.canon) && path(z.canon) !== path(z.p)),
    },
    sampled: pages.length,
    problems,
    duplicates,
    answerReady,
    schema,
    homepage: { title: home?.title ?? "", description: home?.description ?? "", h1: (home?.headings ?? []).filter((h) => h.level === 1).map((h) => h.text), text: (home?.text ?? "").slice(0, 1200) },
    sample: pages.map((z) => ({ path: z.path, status: z.status, words: z.words, h1: z.h1, internalLinks: z.internalLinks, outboundLinks: z.outboundLinks, title: z.title.slice(0, 70) })),
    issues: [],
    good: [],
    notChecked: [
      ...notChecked,
      "Whether pages are really indexed: only Google Search Console and Bing Webmaster Tools show that. A site search is a hint, not proof.",
      "Author and date flags are text matches on the raw HTML.",
      "Pages that need JavaScript to show their text: re-run with --render to read them through Chrome.",
    ],
  };
  report.issues = rankIssues(report);
  report.good = goodThings(report);
  return report;
}

const LEVELS: Record<number, string> = { 1: "Reachable", 2: "One address", 3: "Indexed", 4: "Readable", 5: "Distinct", 6: "Useful", 7: "Convincing" };

function rankIssues(r: AuditReport): AuditIssue[] {
  const out: AuditIssue[] = [];
  const add = (level: AuditIssue["level"], problem: string, t: Tally | number, why: string, fix: string, examples: string[] = []) => {
    const count = typeof t === "number" ? t : t.n;
    if (!count) return;
    out.push({ level, levelName: LEVELS[level], problem, count, examples: typeof t === "number" ? examples : t.examples, why, fix });
  };
  if (r.robotsStatus >= 500 || r.robotsStatus === 0) add(1, `robots.txt answers ${r.robotsStatus || "nothing"}`, 1, "Crawlers that cannot read robots.txt may stay away from the whole site.", "Serve a plain robots.txt with status 200.");
  add(1, "robots.txt blocks search or AI crawlers", r.robotsBlocksAiCrawlers.length, "Blocked crawlers cannot cite you: " + r.robotsBlocksAiCrawlers.join(", ") + ".", "Allow Googlebot, Bingbot, OAI-SearchBot, PerplexityBot and Claude-SearchBot. Training crawlers (GPTBot, Google-Extended) are a separate choice.", r.robotsBlocksAiCrawlers);
  add(1, "sitemap addresses that do not answer 200", r.wholeSitemap.notOk, "Dead or redirecting sitemap entries waste crawl budget and signal neglect.", "Regenerate the sitemap from live pages only; remove or redirect the dead ones.");
  if (!r.sitemapFound) add(1, "no sitemap found", 1, "Search engines discover pages slower and may miss some.", "Publish /sitemap.xml with true lastmod dates and declare it in robots.txt.");
  add(2, "sitemap uses a different host than the live site", r.hostMismatch.sitemap, "www and non-www mixed: engines split signals between two addresses.", "Pick one host, 301 the other, regenerate the sitemap on the chosen host.");
  add(2, "canonical points to another host", r.hostMismatch.canonical, "The page tells engines its official copy lives elsewhere.", "Canonical must use the chosen host.");
  add(2, "canonical points to the homepage", r.wholeSitemap.canonicalIsHome, "Engines will index the homepage instead of these pages.", "Each page's canonical must be its own address.");
  add(2, "canonical points to another page", r.wholeSitemap.canonicalOtherPage, "These pages give their ranking to a different page.", "Check each: intended (duplicate) or a template bug.");
  add(2, "pages that redirect", r.problems.redirects, "Internal links and sitemap entries should point at the final address.", "Update links and sitemap to the destination.");
  add(3, "pages marked noindex", r.problems.noindex, "They will never appear in Google or in AI answers that search the web.", "Remove noindex unless intentional.");
  add(4, "pages empty without JavaScript", r.problems.emptyWithoutJs, "Crawlers that do not run scripts see nothing to index or quote.", "Render text on the server or pre-render; re-check with --render to confirm.");
  add(5, "duplicate titles", r.duplicates.title.reduce((n, d) => n + d.n, 0), "Engines cannot tell the pages apart.", "One title per page saying what only it answers.", r.duplicates.title.flatMap((d) => d.examples).slice(0, 6));
  add(5, "duplicate descriptions", r.duplicates.description.reduce((n, d) => n + d.n, 0), "Same snippet everywhere, nothing to choose.", "Write a description that reads like the page's answer.", r.duplicates.description.flatMap((d) => d.examples).slice(0, 6));
  add(5, "identical openings", r.duplicates.opening.reduce((n, d) => n + d.n, 0), "Boilerplate before the content looks like thin or scaled pages.", "Start each page with its own answer.", r.duplicates.opening.flatMap((d) => d.examples).slice(0, 6));
  add(5, "no title", r.problems.noTitle, "Nothing to show in results.", "Add a title under about 60 characters.");
  add(5, "no meta description", r.problems.noDescription, "Engines pick a random snippet.", "Add a 70–165 character description.");
  add(5, "not exactly one H1", r.problems.h1NotOne, "The page does not say what it is about.", "One H1 that states the question the page answers.");
  add(5, "thin pages under 250 words", r.problems.thinUnder250Words, "Little to cite; many thin pages read as scaled content.", "Merge, expand with something original, or noindex.");
  add(5, "no canonical tag", r.problems.noCanonical, "Parameters and mirrors can split the page.", "Add a self-referencing canonical.");
  add(6, "no outgoing sources", r.problems.noOutgoingSources, "Pages that name no sources are trusted less by readers and engines.", "Link every number to where it came from.");
  add(6, "fewer than three internal links", r.problems.fewInternalLinks, "Pages with few links in are found and crawled less.", "Link related pages to each other and to the page that sells.");
  add(6, "images without alt text", r.problems.imagesWithoutAlt, "Pictures that say nothing to engines or screen readers.", "Alt text that says what the picture shows.");
  if (r.sampled && r.answerReady.dated.n < r.sampled / 2) add(6, "most pages carry no visible date", r.sampled - r.answerReady.dated.n, "Answer engines prefer dated, current pages.", "Show a real published/updated date and keep it true.");
  if (r.sampled && r.answerReady.withAuthor.n < r.sampled / 2) add(6, "most pages carry no author", r.sampled - r.answerReady.withAuthor.n, "No one to believe.", "Name an author with a reason to be believed; add an author page.");
  add(6, "invalid JSON-LD", r.problems.invalidJsonLd, "Broken structured data is ignored.", "Validate the JSON.");
  return out.sort((a, b) => a.level - b.level || b.count - a.count).slice(0, 12);
}

function goodThings(r: AuditReport): string[] {
  const g: string[] = [];
  if (r.robotsStatus === 200 && !r.robotsBlocksAiCrawlers.length) g.push("robots.txt is served and allows search and AI crawlers");
  if (r.sitemapFound && r.wholeSitemap.notOk.n === 0) g.push(`sitemap found with ${r.sitemapUrls} addresses, all answering 200`);
  if (r.sampled && r.problems.noTitle.n === 0 && r.problems.noDescription.n === 0) g.push("every sampled page has its own title and description");
  if (r.duplicates.title.length === 0 && r.sampled > 1) g.push("no duplicate titles in the sample");
  if (r.answerReady.withTable.n) g.push(`${r.answerReady.withTable.n} sampled pages use real tables`);
  if (Object.keys(r.schema).length) g.push("structured data present: " + Object.entries(r.schema).map(([k, v]) => `${k} (${v})`).join(", "));
  if (r.distinctDates > 3) g.push(`sitemap dates vary (${r.distinctDates} distinct), so lastmod looks real`);
  return g;
}

export function renderAudit(r: AuditReport): string {
  const L: string[] = [];
  L.push(`# Site audit: ${r.site} (${r.checked})`);
  L.push("");
  const top = r.issues[0];
  L.push(top ? `**Verdict:** the biggest problem is at level ${top.level} (${top.levelName}): ${top.problem} on ${top.count} page(s). Fix levels 1–2 before anything below them.` : "**Verdict:** no structural problems found in the sample; work on usefulness and conversion.");
  L.push("");
  L.push(`Sitemap: ${r.sitemapFound ? `${r.sitemapUrls} addresses, ${r.wholeSitemap.checked} status-checked` : "none found"}. Sample read in depth: ${r.sampled}. robots.txt: ${r.robotsStatus}.`);
  if (r.newest) L.push(`Sitemap dates: ${r.oldest} → ${r.newest} (${r.distinctDates} distinct).`);
  L.push("");
  if (r.issues.length) {
    L.push("| # | Level | Problem | Pages | Why it matters | Exact fix | Examples |");
    L.push("| --- | --- | --- | --- | --- | --- | --- |");
    r.issues.forEach((i, n) => L.push(`| ${n + 1} | ${i.level} ${i.levelName} | ${i.problem} | ${i.count} | ${i.why} | ${i.fix} | ${i.examples.slice(0, 3).join(", ")} |`));
    L.push("");
  }
  L.push("**Already good (do not break):** " + (r.good.length ? r.good.join("; ") : "nothing stood out") + ".");
  L.push("");
  L.push("**Read the homepage as a buyer** (who is it for, what do they get, why believe it, what to do next):");
  L.push(`- Title: ${r.homepage.title || "(none)"}`);
  L.push(`- Description: ${r.homepage.description || "(none)"}`);
  L.push(`- H1: ${r.homepage.h1.join(" | ") || "(none)"}`);
  L.push(`- First words: ${r.homepage.text.slice(0, 400).replace(/\n/g, " ")}`);
  L.push("");
  L.push("**Not checked:** " + r.notChecked.join(" "));
  L.push("");
  L.push("Sections: " + Object.entries(r.sections).map(([k, v]) => `${k} (${v})`).join(", "));
  return L.join("\n");
}
