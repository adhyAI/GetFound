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
    })
    .default({}),
});

export type Config = z.infer<typeof ConfigSchema>;
export type Brand = z.infer<typeof BrandSchema>;
export type Persona = z.infer<typeof PersonaSchema>;
export type Topic = z.infer<typeof TopicSchema>;

/** All brands the user cares about (self first), with exclusions removed. */
export function trackedBrands(cfg: Config): Brand[] {
  const ex = new Set(cfg.excludeBrands.map((b) => b.toLowerCase()));
  return [cfg.brand, ...cfg.competitors].filter((b) => !ex.has(b.name.toLowerCase()));
}
