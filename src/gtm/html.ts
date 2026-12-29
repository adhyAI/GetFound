/**
 * Dependency-free HTML inspection for the site audit and page check.
 * It is a tag tokenizer, not a browser: good enough for titles, headings, links,
 * word counts and JSON-LD; `--render` in the CLI gets the rendered DOM from Chrome instead.
 */

export interface Heading {
  level: number;
  text: string;
  /** Text between this heading and the next one. */
  body: string;
}

export interface PageInfo {
  title: string;
  description: string;
  canonical: string;
  robotsMeta: string;
  h1: number;
  h2: number;
  headings: Heading[];
  tables: number;
  images: number;
  imagesWithoutAlt: number;
  links: { href: string; text: string; internal: boolean }[];
  jsonLdTypes: string[];
  invalidJsonLd: boolean;
  dated: boolean;
  author: boolean;
  /** Main text with scripts, styles, nav, header and footer removed. */
  text: string;
  words: number;
}

const RAW = new Set(["script", "style", "noscript", "template", "svg"]);
const SKIP = new Set(["nav", "footer", "header"]);
const BLOCK = new Set(["p", "li", "td", "th", "div", "section", "article", "table", "figcaption", "dd", "dt", "br", "tr", "h1", "h2", "h3", "h4", "h5", "h6", "blockquote", "pre"]);

export function decodeEntities(s: string): string {
  return s
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&#x([0-9a-f]+);/gi, (_, h) => String.fromCodePoint(parseInt(h, 16)))
    .replace(/&#(\d+);/g, (_, d) => String.fromCodePoint(Number(d)));
}

function parseAttrs(raw: string): Record<string, string> {
  const out: Record<string, string> = {};
  const re = /([\w:-]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'>]+)))?/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(raw))) out[m[1].toLowerCase()] = decodeEntities(m[2] ?? m[3] ?? m[4] ?? "");
  return out;
}

export function bareHost(host: string): string {
  return host.replace(/^www\./, "").toLowerCase();
}

export function parsePage(html: string, baseUrl?: string): PageInfo {
  const info: PageInfo = {
    title: "",
    description: "",
    canonical: "",
    robotsMeta: "",
    h1: 0,
    h2: 0,
    headings: [],
    tables: 0,
    images: 0,
    imagesWithoutAlt: 0,
    links: [],
    jsonLdTypes: [],
    invalidJsonLd: false,
    dated: /datePublished|dateModified|<time[\s>]/i.test(html),
    author: /"author"\s*:\s*[[{]|rel=["']author["']|class=["'][^"']*\bauthor\b/i.test(html),
    text: "",
    words: 0,
  };
  const base = baseUrl ? safeUrl(baseUrl) : null;
  const re = /<!--[\s\S]*?-->|<!\[CDATA\[[\s\S]*?\]\]>|<!DOCTYPE[^>]*>|<(\/?)([a-zA-Z][\w:-]*)([^>]*)>|([^<]+)/g;
  let m: RegExpExecArray | null;
  const skipStack: string[] = [];
  let inTitle = false;
  let heading: Heading | null = null;
  let link: { href: string; text: string; internal: boolean } | null = null;
  let text = "";
  const addText = (t: string) => {
    if (skipStack.length) return;
    text += t;
    if (heading) heading.text += t;
    else if (info.headings.length) info.headings[info.headings.length - 1].body += t;
    if (link) link.text += t;
  };
  while ((m = re.exec(html))) {
    if (m[4] !== undefined) {
      if (inTitle && !skipStack.length) info.title += decodeEntities(m[4]);
      else addText(decodeEntities(m[4]));
      continue;
    }
    if (m[2] === undefined) continue; // comment / doctype
    const closing = m[1] === "/";
    const tag = m[2].toLowerCase();
    const attrs = closing ? {} : parseAttrs(m[3] || "");
    if (!closing && RAW.has(tag) && !/\/\s*$/.test(m[3] || "")) {
      const end = html.toLowerCase().indexOf(`</${tag}`, re.lastIndex);
      const inner = end === -1 ? "" : html.slice(re.lastIndex, end);
      if (tag === "script" && /ld\+json/i.test(attrs.type || "")) {
        try {
          const j = JSON.parse(inner.trim());
          const nodes: any[] = ([] as any[]).concat(j["@graph"] ?? j);
          for (const n of nodes) info.jsonLdTypes.push(([] as any[]).concat(n?.["@type"] ?? "untyped").join("/"));
        } catch {
          info.invalidJsonLd = true;
        }
      }
      re.lastIndex = end === -1 ? html.length : end;
      continue;
    }
    if (closing) {
      if (tag === "title") inTitle = false;
      if (skipStack.length && skipStack[skipStack.length - 1] === tag) {
        skipStack.pop();
        continue;
      }
      if (skipStack.length) continue;
      if (heading && tag === `h${heading.level}`) heading = null;
      if (tag === "a" && link) {
        link.text = link.text.replace(/\s+/g, " ").trim();
        info.links.push(link);
        link = null;
      }
      if (BLOCK.has(tag)) addText("\n");
      continue;
    }
    // opening tag
    if (tag === "title" && !skipStack.length) inTitle = true;
    else if (tag === "meta") {
      const key = (attrs.name || attrs.property || "").toLowerCase();
      if (key === "description" && !info.description) info.description = attrs.content || "";
      if (key === "robots") info.robotsMeta = attrs.content || "";
    } else if (tag === "link" && /(^|\s)canonical(\s|$)/i.test(attrs.rel || "")) info.canonical = attrs.href || "";
    if (SKIP.has(tag)) {
      skipStack.push(tag);
      continue;
    }
    if (skipStack.length) continue;
    if (/^h[1-3]$/.test(tag)) {
      heading = { level: Number(tag[1]), text: "", body: "" };
      info.headings.push(heading);
      if (tag === "h1") info.h1++;
      if (tag === "h2") info.h2++;
    } else if (tag === "table") info.tables++;
    else if (tag === "img") {
      info.images++;
      if (!("alt" in attrs)) info.imagesWithoutAlt++;
    } else if (tag === "a" && attrs.href) {
      const href = attrs.href.trim();
      if (!/^(#|javascript:|mailto:|tel:)/i.test(href)) {
        const abs = base ? safeUrl(href, base.href) : safeUrl(href);
        link = { href: abs?.href ?? href, text: "", internal: !!(abs && base && bareHost(abs.host) === bareHost(base.host)) };
      }
    }
    if (BLOCK.has(tag) && tag !== "br") addText("\n");
    if (tag === "br") addText("\n");
  }
  info.title = info.title.replace(/\s+/g, " ").trim();
  for (const h of info.headings) {
    h.text = h.text.replace(/\s+/g, " ").trim();
    h.body = h.body.replace(/[ \t]+/g, " ").replace(/\n\s*\n+/g, "\n").trim();
  }
  info.text = text.replace(/[ \t]+/g, " ").replace(/\n\s*\n+/g, "\n").trim();
  info.words = info.text ? info.text.split(/\s+/).length : 0;
  return info;
}

export function safeUrl(u: string, base?: string): URL | null {
  try {
    return new URL(u, base);
  } catch {
    return null;
  }
}

/** Minimal robots.txt reader: longest-match Allow/Disallow for the best-matching user-agent group. */
export class Robots {
  private groups: { agents: string[]; rules: { allow: boolean; path: string }[] }[] = [];
  constructor(text: string) {
    let cur: { agents: string[]; rules: { allow: boolean; path: string }[] } | null = null;
    let lastWasAgent = false;
    for (const raw of text.split(/\r?\n/)) {
      const line = raw.replace(/#.*$/, "").trim();
      if (!line) continue;
      const i = line.indexOf(":");
      if (i === -1) continue;
      const key = line.slice(0, i).trim().toLowerCase();
      const val = line.slice(i + 1).trim();
      if (key === "user-agent") {
        if (!cur || !lastWasAgent) {
          cur = { agents: [], rules: [] };
          this.groups.push(cur);
        }
        cur.agents.push(val.toLowerCase());
        lastWasAgent = true;
      } else if ((key === "allow" || key === "disallow") && cur) {
        cur.rules.push({ allow: key === "allow", path: val });
        lastWasAgent = false;
      } else lastWasAgent = false;
    }
  }
  canFetch(agent: string, path: string): boolean {
    const a = agent.toLowerCase();
    let group = this.groups.filter((g) => g.agents.some((n) => n !== "*" && a.includes(n))).sort((x, y) => Math.max(...y.agents.map((s) => s.length)) - Math.max(...x.agents.map((s) => s.length)))[0];
    if (!group) group = this.groups.find((g) => g.agents.includes("*"))!;
    if (!group) return true;
    let best: { allow: boolean; path: string } | null = null;
    for (const r of group.rules) {
      if (!r.path) continue;
      if (matchRule(r.path, path) && (!best || r.path.length > best.path.length || (r.path.length === best.path.length && r.allow))) best = r;
    }
    return best ? best.allow : true;
  }
}

function matchRule(rule: string, path: string): boolean {
  const esc = rule.replace(/[.+?^${}()|[\]\\]/g, "\\$&").replace(/\*/g, ".*");
  return new RegExp("^" + esc.replace(/\\\$$/, "$")).test(path);
}

export interface Fetched {
  status: number;
  url: string;
  redirected: boolean;
  xRobots: string;
  body: string;
  error?: string;
}

export type Fetcher = (url: string) => Promise<Fetched>;

export const UA = "Mozilla/5.0 (compatible; GetFound/0.2; +https://github.com/adhyAI/GetFound)";

export const httpFetcher: Fetcher = async (url) => {
  try {
    const r = await fetch(url, { redirect: "follow", headers: { "user-agent": UA, accept: "text/html,application/xml,text/plain,*/*" }, signal: AbortSignal.timeout(30000) });
    return { status: r.status, url: r.url, redirected: r.redirected || r.url !== url, xRobots: r.headers.get("x-robots-tag") || "", body: await r.text() };
  } catch (e) {
    return { status: 0, url, redirected: false, xRobots: "", body: "", error: e instanceof Error ? e.message : String(e) };
  }
};

export async function mapLimit<T, R>(items: T[], limit: number, fn: (t: T, i: number) => Promise<R>): Promise<R[]> {
  const out: R[] = new Array(items.length);
  let next = 0;
  await Promise.all(
    Array.from({ length: Math.min(limit, items.length) }, async () => {
      while (next < items.length) {
        const i = next++;
        out[i] = await fn(items[i], i);
      }
    }),
  );
  return out;
}
