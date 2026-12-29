import type { Config, PromptType } from "../config/schema.js";
import { askClaudeJson } from "../llm/client.js";
import { defaultIntent, type PromptDraft } from "./validate.js";

const SIX_TYPES = `
You are building an AEO (Answer Engine Optimization) prompt library — the set of questions real buyers type into ChatGPT, Perplexity, Gemini and Google AI Mode. Each prompt is one of six types, and each type has a bar it must clear:

1. discovery — commercial exploration. Must NOT name any brand. Must include a trigger word (tool, software, platform, provider, solution, service, app, vendor, agency…). Should return a list. e.g. "What are the best project management tools for a small agency?"
2. competitor — head to head. Names THE BRAND and ONE competitor, gives a use case, asks explicitly for a recommendation. e.g. "Asana or Monday for a ten-person agency? Which would you recommend?"
3. validation — yes/no about ONE capability of THE BRAND. e.g. "Does Asana integrate with QuickBooks?"
4. accuracy — a fact about THE BRAND that can be checked against its own site (pricing, limits, locations, founding year). e.g. "How much does Asana cost per month?"
5. sentiment — asks for pros and cons / strengths and weaknesses of THE BRAND, ideally by attribute. e.g. "What are the pros and cons of Asana for agencies?"
6. market_perception — how the category is framed. Must NOT name any brand. e.g. "How should a small agency evaluate project management tools?"

Rules: write the way a real person types (full natural questions, varied phrasing, not keywords). Avoid biased wording that leads toward the brand. Use the topic's attributes to vary angle. Spread across types roughly: 4 discovery, 1 competitor, 1 validation, 1 accuracy, 1 sentiment, 2 market_perception per 10 prompts.`;

export interface GenerateOptions {
  perTopic: number;
  topicIds?: string[];
  types?: PromptType[];
}

export async function generatePrompts(cfg: Config, opts: GenerateOptions): Promise<PromptDraft[]> {
  const topics = cfg.topics.filter((t) => !opts.topicIds || opts.topicIds.includes(t.id));
  const out: PromptDraft[] = [];
  for (const topic of topics) {
    const prompt = `${SIX_TYPES}

Category: ${cfg.category}
Brand: ${cfg.brand.name}${cfg.brand.aliases.length ? ` (aliases: ${cfg.brand.aliases.join(", ")})` : ""}
Competitors: ${cfg.competitors.map((c) => c.name).join(", ") || "(none configured — skip competitor type)"}
Topic: ${topic.name}
Attributes we want AI to associate with the brand in this topic: ${topic.attributes.join("; ") || "(none given)"}
Language: ${cfg.language}
${opts.types ? `Only generate these types: ${opts.types.join(", ")}` : ""}

Generate exactly ${opts.perTopic} prompts for this topic. Return ONLY a JSON array of objects: {"text": string, "type": one of the six type ids}.`;
    const items = await askClaudeJson<{ text: string; type: PromptType }[]>(prompt, { model: cfg.llm.model, maxTokens: 4000 });
    for (const it of items) {
      if (!it?.text || !it?.type) continue;
      out.push({ text: it.text.trim(), type: it.type, intent: defaultIntent(it.type), topicId: topic.id, tags: [`intent:${defaultIntent(it.type)}`, `type:${it.type}`] });
    }
  }
  return out;
}
