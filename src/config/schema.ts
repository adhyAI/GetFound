import { z } from "zod";

export const ENGINE_IDS = ["chatgpt", "perplexity", "gemini", "claude", "aimode", "aio"] as const;
export type EngineId = (typeof ENGINE_IDS)[number];

export const PROMPT_TYPES = ["discovery", "competitor", "validation", "accuracy", "sentiment", "market_perception"] as const;
export type PromptType = (typeof PROMPT_TYPES)[number];

export const INTENTS = ["commercial", "informational"] as const;
export type Intent = (typeof INTENTS)[number];

export const CITATION_CATEGORIES = ["owned", "competition", "social", "earned_media", "earned_institutions", "pr_wire", "other"] as const;
export type CitationCategory = (typeof CITATION_CATEGORIES)[number] | (string & {});

export const BrandSchema = z.object({
  name: z.string().min(1),
  aliases: z.array(z.string()).default([]),
  domains: z.array(z.string()).default([]),
});

export const PersonaSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  /** Short description injected before the prompt, e.g. "I am a CTO at a 50-person fintech startup." Motivations and pain points matter most. */
  description: z.string().min(1).max(600),
});

export const TopicSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  /** What you want AI to say about you in this topic (attributes). Used by the prompt generator. */
  attributes: z.array(z.string()).default([]),
});

export const CitationRuleSchema = z.object({
  /** domain or domain/path prefix, e.g. "g2.com" or "medium.com/@yourbrand" */
  match: z.string().min(1),
  category: z.string().min(1),
});

/** One reader the editorial desk writes for (a "lens"): a site, a named reader and the question that reader owns. */
export const LensSchema = z.object({
  id: z.string().min(1),
  /** Site or section the article is published on, e.g. "blog.acme.com" or "acme.com/guides". */
  site: z.string().default(""),
  /** The reader in one line, e.g. "Owner paying the bill". */
  reader: z.string().min(1),
  /** The one question this lens owns, e.g. "What does it cost and when does it pay back?" */
  question: z.string().min(1),
  /** What the reader leaves with, e.g. "A formula with their own numbers". */
  give: z.string().default(""),
});

/** Go-to-market settings used by the gtm-* skills. All optional; defaults suit a founder promoting their own product. */
export const GtmSchema = z.object({
  /** owner = your own product; client/affiliate/partner = you promote someone else's and must disclose it. */
  relationship: z.enum(["owner", "client", "affiliate", "partner", "none"]).default("owner"),
  /** Exact disclosure sentence every piece uses when relationship is not owner. */
  disclosure: z.string().default(""),
  /** Countries the readers are in; publish-check looks up their rules (US, DE, ...). */
  markets: z.array(z.string()).default(["US"]),
  channels: z.object({ main: z.string().default("linkedin"), support: z.string().default("email"), library: z.string().default("blog") }).default({}),
  tracking: z
    .object({
      /** Sub-id parameter on partner links (PartnerStack: sid1). */
      affiliateParam: z.string().default("sid1"),
      /** Partner/referral link the tracked page link forwards to, if any. */
      affiliateUrl: z.string().default(""),
      /** Name of the signup key event in analytics. */
      signupEvent: z.string().default("signup"),
    })
    .default({}),
  /** Readers the editorial desk writes for. Default: the brand site and the first persona. */
  lenses: z.array(LensSchema).default([]),
  /** Paths to voice cards (Markdown) for idea-to-post. */
  voiceCards: z.array(z.string()).default([]),
  /** The brand's recurring video/story structure, if it has one (see gtm-scene-finder). */
  signatureFormat: z.string().default(""),
  publishing: z.object({ repo: z.string().default(""), cms: z.string().default(""), branchPrefix: z.string().default("content/") }).default({}),
  /** Words the brand never uses, from creative-strategy's brand card. */
  neverSay: z.array(z.string()).default([]),
  /** Gap finder (`getfound gaps`): where public evidence of pain is collected from. */
  gaps: z
    .object({
      /** Sources to run; empty = every keyless HTTP source (hn, stackexchange, github, reddit, appstore, suggest). Chrome sources: g2, capterra, trustpilot, producthunt. */
      sources: z.array(z.string()).default([]),
      /** Rivals with an iOS app: their App Store reviews (1–3 stars) become evidence. */
      rivalApps: z.array(z.object({ name: z.string().min(1), appStoreId: z.string().min(1) })).default([]),
      /** Subreddits to search inside (without r/); empty = all of Reddit. */
      communities: z.array(z.string()).default([]),
    })
    .default({}),
});

export const ConfigSchema = z.object({
  version: z.literal(1).default(1),
  category: z.string().min(1).describe("Market category, e.g. 'project management software for agencies'"),
  brand: BrandSchema,
  competitors: z.array(BrandSchema).default([]),
  /** Brands to exclude from every calculation (Profound's "blacklist"). */
  excludeBrands: z.array(z.string()).default([]),
  topics: z.array(TopicSchema).min(1),
  personas: z.array(PersonaSchema).max(3).default([]),
  regions: z.array(z.string()).min(1).default(["US"]),
  language: z.string().default("en"),
  engines: z.array(z.enum(ENGINE_IDS)).min(1).default(["chatgpt", "perplexity", "gemini", "claude"]),
  citationRules: z.array(CitationRuleSchema).default([]),
  llm: z
    .object({
      model: z.string().default("claude-sonnet-5-6"),
      fastModel: z.string().default("claude-haiku-5-5"),
    })
    .default({}),
  browser: z
    .object({
      /** Path to a Chrome/Chromium/Edge binary. Auto-detected if omitted. */
      executablePath: z.string().optional(),
      /** Dedicated persistent profile directory. Defaults to ~/.getfound/chrome-profile */
      profileDir: z.string().optional(),
      cdpPort: z.number().int().default(9333),
      headless: z.boolean().default(false),
      /** Seconds to wait for an answer to finish streaming. */
      answerTimeoutSec: z.number().default(90),
      /** Query engines at the same time (one tab each). Default false: one engine at a time looks more like a person. */
      parallelEngines: z.boolean().default(false),
      /** `run --plan`, `prompts generate` and `init` warn when the daily matrix would take longer than this. */
      maxDailyMinutes: z.number().default(180),
    })
    .default({}),
  gtm: GtmSchema.default({}),
});

export type Config = z.infer<typeof ConfigSchema>;
export type Gtm = z.infer<typeof GtmSchema>;
export type Lens = z.infer<typeof LensSchema>;

/** Editorial-desk lenses, falling back to one lens per persona (or the brand itself). */
export function lensesOf(cfg: Config): Lens[] {
  if (cfg.gtm.lenses.length) return cfg.gtm.lenses;
  const site = cfg.brand.domains[0] ?? "";
  if (cfg.personas.length) return cfg.personas.map((p) => ({ id: p.id, site, reader: p.name, question: `What should ${p.name.toLowerCase()} know before choosing ${cfg.category}?`, give: "A decision they can defend" }));
  return [{ id: "buyer", site, reader: `Buyer of ${cfg.category}`, question: `How do I choose ${cfg.category}?`, give: "A decision they can defend" }];
}
export type Brand = z.infer<typeof BrandSchema>;
export type Persona = z.infer<typeof PersonaSchema>;
export type Topic = z.infer<typeof TopicSchema>;

/** All brands the user cares about (self first), with exclusions removed. */
export function trackedBrands(cfg: Config): Brand[] {
  const ex = new Set(cfg.excludeBrands.map((b) => b.toLowerCase()));
  return [cfg.brand, ...cfg.competitors].filter((b) => !ex.has(b.name.toLowerCase()));
}
