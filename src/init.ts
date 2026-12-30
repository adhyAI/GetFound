import { ConfigSchema, type Config } from "./config/schema.js";
import { askClaudeJson } from "./llm/client.js";

/** Fetch a page's readable text (homepage + a few linked pages) without a browser. */
export async function fetchSiteText(url: string, maxPages = 4): Promise<{ url: string; text: string }[]> {
  const base = new URL(url);
  const seen = new Set<string>();
  const out: { url: string; text: string }[] = [];
  const queue = [base.toString()];
  while (queue.length && out.length < maxPages) {
    const u = queue.shift()!;
    if (seen.has(u)) continue;
    seen.add(u);
    try {
      const r = await fetch(u, { headers: { "user-agent": "Mozilla/5.0 (compatible; GetFound/0.1; +https://github.com/adhyAI/GetFound)" }, signal: AbortSignal.timeout(15000), redirect: "follow" });
      if (!r.ok) continue;
      const html = await r.text();
      out.push({ url: u, text: htmlToText(html).slice(0, 12000) });
      if (out.length === 1) {
        const links = [...html.matchAll(/href="([^"#?]+)"/g)].map((m) => m[1]);
        for (const l of links) {
          try {
            const abs = new URL(l, base);
            if (abs.hostname === base.hostname && /pricing|features|product|about|solutions|integrations|customers|compare|help|docs|faq|alternative/i.test(abs.pathname)) queue.push(abs.toString());
          } catch {
            /* skip */
          }
        }
      }
    } catch {
      /* skip */
    }
  }
  return out;
}

export function htmlToText(html: string): string {
  return html
    .replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<noscript[\s\S]*?<\/noscript>/gi, " ")
    .replace(/<\/(p|div|h\d|li|br|section|article|tr)>/gi, "\n")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/[ \t]+/g, " ")
    .replace(/\n\s*\n+/g, "\n")
    .trim();
}

export interface ProposedConfig {
  category: string;
  brand: { name: string; aliases: string[]; domains: string[] };
  competitors: { name: string; aliases: string[]; domains: string[] }[];
  topics: { id: string; name: string; attributes: string[] }[];
  personas: { id: string; name: string; description: string }[];
}

/** Ask Claude to propose the whole config from the site (Profound: category → topics → attributes → competitors). */
export async function proposeConfig(url: string, model: string, hints: { brandName?: string; competitors?: string[] } = {}): Promise<Config> {
  const pages = await fetchSiteText(url);
  const domain = new URL(url).hostname.replace(/^www\./, "");
  const prompt = `You are setting up Answer Engine Optimization tracking for the company whose website text is below.

Return ONLY JSON matching:
{
  "category": "one line: the market category a buyer would name, e.g. 'project management software for agencies'",
  "brand": {"name": "canonical brand name", "aliases": ["other spellings/short forms people and AI use"], "domains": ["${domain}", "other owned domains if obvious"]},
  "competitors": [{"name": "...", "aliases": [], "domains": ["competitor.com"]}],   // 4–6 direct competitors an AI would name in this category
  "topics": [{"id": "kebab-case", "name": "Topic name", "attributes": ["what we want AI to say about us in this topic — 2–4 concrete attributes"]}],  // 5–8 topics: the jobs/use-cases buyers ask AI about, not features
  "personas": [{"id": "kebab", "name": "...", "description": "First person, 1–2 sentences, with motivations and pain points. e.g. 'I run a 12-person design agency and I am tired of tools that need an admin.'"}]  // exactly 2
}
${hints.brandName ? `The brand is "${hints.brandName}".` : ""}
${hints.competitors?.length ? `Known competitors to include: ${hints.competitors.join(", ")}.` : ""}

WEBSITE TEXT:
${pages.map((p) => `--- ${p.url}\n${p.text}`).join("\n\n").slice(0, 40000) || "(could not fetch the site — infer from the domain name " + domain + ")"}`;
  const proposed = await askClaudeJson<ProposedConfig>(prompt, { model, maxTokens: 4000 });
  return ConfigSchema.parse({
    category: proposed.category,
    brand: { ...proposed.brand, domains: [...new Set([domain, ...(proposed.brand.domains ?? [])])] },
    competitors: (proposed.competitors ?? []).slice(0, 8),
    topics: (proposed.topics ?? []).slice(0, 10).map((t) => ({ ...t, id: slug(t.id || t.name) })),
    personas: (proposed.personas ?? []).slice(0, 3).map((p) => ({ ...p, id: slug(p.id || p.name) })),
  });
}

export function slug(s: string): string {
  return s
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 40);
}

export function minimalConfig(brandName: string, domain: string, category: string, competitors: string[] = []): Config {
  return ConfigSchema.parse({
    category,
    brand: { name: brandName, aliases: [], domains: [domain] },
    competitors: competitors.map((name) => ({ name, aliases: [], domains: [] })),
    topics: [{ id: "core", name: `${category} — core`, attributes: [] }],
  });
}
