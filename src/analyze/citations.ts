import type { Config } from "../config/schema.js";

export interface Citation {
  url: string;
  domain: string;
  category: string;
  position: number;
}

const SOCIAL = ["reddit.com", "youtube.com", "youtu.be", "linkedin.com", "x.com", "twitter.com", "facebook.com", "instagram.com", "tiktok.com", "quora.com", "medium.com", "substack.com", "threads.net", "pinterest.com", "news.ycombinator.com", "producthunt.com", "github.com", "stackoverflow.com", "discord.com"];
const PR_WIRE = ["prnewswire.com", "businesswire.com", "globenewswire.com", "prweb.com", "newswire.com", "accesswire.com", "einpresswire.com", "openpr.com", "marketwired.com"];
const INSTITUTION_TLDS = [".edu", ".gov", ".ac.uk", ".org", ".int", ".mil"];
const INSTITUTIONS = ["wikipedia.org", "wikimedia.org", "britannica.com", "nih.gov", "who.int", "ieee.org", "acm.org", "arxiv.org"];
const REVIEW_AND_MEDIA_HINTS = ["g2.com", "capterra.com", "trustradius.com", "getapp.com", "softwareadvice.com", "trustpilot.com", "gartner.com", "forrester.com", "techradar.com", "zapier.com", "forbes.com", "techcrunch.com", "theverge.com", "wired.com", "cnet.com", "pcmag.com", "nytimes.com", "wsj.com", "bloomberg.com", "reuters.com", "hubspot.com"];

export function domainOf(url: string): string {
  try {
    const h = new URL(url).hostname.toLowerCase();
    return h.startsWith("www.") ? h.slice(4) : h;
  } catch {
    return url.toLowerCase();
  }
}

function hostMatches(domain: string, rule: string): boolean {
  rule = rule.toLowerCase().replace(/^www\./, "");
  return domain === rule || domain.endsWith("." + rule);
}

/**
 * Assign a citation category. Precedence: user rules → owned → competition → social → pr_wire →
 * institutions → earned_media (known publishers/review sites) → other.
 * Profound's categories: owned, competition, social, earned_media, earned_institutions, pr_wire, other, custom.
 */
export function classifyCitation(url: string, cfg: Config): string {
  const domain = domainOf(url);
  const lower = url.toLowerCase();
  for (const r of cfg.citationRules) {
    const m = r.match.toLowerCase().replace(/^https?:\/\//, "").replace(/^www\./, "");
    if (m.includes("/")) {
      if (lower.replace(/^https?:\/\//, "").replace(/^www\./, "").startsWith(m)) return r.category;
    } else if (hostMatches(domain, m)) return r.category;
  }
  if (cfg.brand.domains.some((d) => hostMatches(domain, d))) return "owned";
  if (cfg.competitors.some((c) => c.domains.some((d) => hostMatches(domain, d)))) return "competition";
  if (SOCIAL.some((s) => hostMatches(domain, s))) return "social";
  if (PR_WIRE.some((s) => hostMatches(domain, s))) return "pr_wire";
  if (INSTITUTIONS.some((s) => hostMatches(domain, s)) || INSTITUTION_TLDS.some((t) => domain.endsWith(t))) return "earned_institutions";
  if (REVIEW_AND_MEDIA_HINTS.some((s) => hostMatches(domain, s))) return "earned_media";
  // Heuristic: news-like hosts
  if (/news|times|post|journal|magazine|review|blog|insider|daily|weekly|tribune|herald|gazette/.test(domain)) return "earned_media";
  return "other";
}

export function classifyAll(urls: string[], cfg: Config): Citation[] {
  const seen = new Set<string>();
  const out: Citation[] = [];
  for (const raw of urls) {
    const url = normalizeUrl(raw);
    if (!url || seen.has(url)) continue;
    seen.add(url);
    out.push({ url, domain: domainOf(url), category: classifyCitation(url, cfg), position: out.length + 1 });
  }
  return out;
}

export function normalizeUrl(u: string): string | null {
  try {
    const url = new URL(u);
    if (!/^https?:$/.test(url.protocol)) return null;
    ["utm_source", "utm_medium", "utm_campaign", "utm_term", "utm_content", "ref", "fbclid", "gclid"].forEach((p) => url.searchParams.delete(p));
    url.hash = "";
    return url.toString();
  } catch {
    return null;
  }
}

/** Hosts that are the engines themselves or trackers; never count as citations. */
export function isEngineOrJunkUrl(u: string): boolean {
  const d = domainOf(u);
  return ["chatgpt.com", "openai.com", "perplexity.ai", "gemini.google.com", "google.com", "claude.ai", "anthropic.com", "googleusercontent.com", "gstatic.com", "bing.com", "duckduckgo.com", "accounts.google.com", "support.google.com", "policies.google.com", "oaistatic.com", "oaiusercontent.com"].some(
    (x) => d === x || d.endsWith("." + x),
  );
}
