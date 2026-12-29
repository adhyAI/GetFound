import type { Config } from "../config/schema.js";
import { trackedBrands } from "../config/schema.js";
import { askClaudeJson } from "../llm/client.js";

export interface Claim {
  brand: string;
  text: string;
  polarity: "positive" | "negative";
  theme: string;
}

export interface LlmExtraction {
  /** Brand/product/company names recommended or compared in the answer, in order of appearance, canonicalised. */
  brands: string[];
  claims: Claim[];
}

/**
 * One Claude call per execution: discover brands we don't track (Profound "Unmapped/Suggestions")
 * and extract sentiment claims about tracked brands. Claims are scored positive or negative only,
 * so positive% + negative% = 100 (Profound's definition).
 */
export async function extractWithLlm(answer: string, cfg: Config, opts: { wantClaims: boolean }): Promise<LlmExtraction> {
  const names = trackedBrands(cfg).map((b) => b.name);
  const prompt = `You analyse an AI answer engine's response for brand monitoring in the category "${cfg.category}".

Tracked brands (use these exact spellings when they appear, including via aliases): ${names.join(", ")}
Aliases: ${trackedBrands(cfg).filter((b) => b.aliases.length).map((b) => `${b.name} = ${b.aliases.join("/")}`).join("; ") || "none"}

Tasks:
1. "brands": list every company/product/brand that the answer recommends, compares or names as an option in this category, in order of first appearance. Use canonical names. Exclude generic terms, the answer engine itself, and sources that are only cited, not recommended.
${opts.wantClaims ? `2. "claims": for each TRACKED brand mentioned, extract each distinct evaluative statement about it as a claim with polarity "positive" or "negative" (no neutral — pick the closer one; skip purely factual statements) and a 1-3 word theme (e.g. "pricing", "ease of use", "support", "integrations", "performance").` : `2. "claims": return an empty array.`}

Return ONLY JSON: {"brands": string[], "claims": [{"brand": string, "text": string, "polarity": "positive"|"negative", "theme": string}]}

ANSWER:
"""
${answer.slice(0, 12000)}
"""`;
  const res = await askClaudeJson<LlmExtraction>(prompt, { model: cfg.llm.fastModel, maxTokens: 2000 });
  return { brands: Array.isArray(res.brands) ? res.brands.filter((b) => typeof b === "string") : [], claims: Array.isArray(res.claims) ? res.claims.filter((c) => c && c.brand && c.text && (c.polarity === "positive" || c.polarity === "negative")) : [] };
}
