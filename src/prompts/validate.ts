import type { Config, Intent, PromptType } from "../config/schema.js";
import { PROMPT_TYPES } from "../config/schema.js";

export interface PromptDraft {
  text: string;
  type: PromptType;
  intent: Intent;
  topicId: string;
  tags?: string[];
}

export interface ValidationIssue {
  level: "error" | "warn";
  message: string;
}

/** Words that signal the user wants recommendations. Without one, discovery prompts often return no brands. */
export const TRIGGER_WORDS = [
  "tool", "tools", "software", "platform", "platforms", "provider", "providers", "solution", "solutions",
  "service", "services", "app", "apps", "vendor", "vendors", "company", "companies", "brand", "brands",
  "product", "products", "agency", "agencies", "alternative", "alternatives", "option", "options", "best", "top",
];

const INTENT_BY_TYPE: Record<PromptType, Intent> = {
  discovery: "commercial",
  competitor: "commercial",
  validation: "commercial",
  accuracy: "informational",
  sentiment: "informational",
  market_perception: "informational",
};

export function defaultIntent(type: PromptType): Intent {
  return INTENT_BY_TYPE[type];
}

function mentionsAny(text: string, names: string[]): string[] {
  const t = text.toLowerCase();
  return names.filter((n) => n && t.includes(n.toLowerCase()));
}

/**
 * Encodes Profound University's bar for each of the six prompt types.
 * Errors mean "this prompt will produce misleading data"; warnings are advice.
 */
export function validatePrompt(p: PromptDraft, cfg: Config): ValidationIssue[] {
  const issues: ValidationIssue[] = [];
  const self = [cfg.brand.name, ...cfg.brand.aliases];
  const comps = cfg.competitors.flatMap((c) => [c.name, ...c.aliases]);
  const selfHit = mentionsAny(p.text, self);
  const compHit = mentionsAny(p.text, comps);
  const words = p.text.toLowerCase().split(/\W+/);
  const hasTrigger = words.some((w) => TRIGGER_WORDS.includes(w));

  if (!PROMPT_TYPES.includes(p.type)) issues.push({ level: "error", message: `unknown type "${p.type}"` });
  if (p.text.trim().split(/\s+/).length < 4) issues.push({ level: "warn", message: "very short — write a full natural question, not keywords" });
  if (!/[?]\s*$/.test(p.text.trim()) && !/^(recommend|compare|list|suggest|give|tell|explain|what|which|how|is|does|do|can|should|who)/i.test(p.text.trim()))
    issues.push({ level: "warn", message: "does not read like a question a real user would type" });

  switch (p.type) {
    case "discovery":
      if (selfHit.length) issues.push({ level: "error", message: `discovery prompt must not name your brand (found "${selfHit[0]}")` });
      if (compHit.length) issues.push({ level: "error", message: `discovery prompt must not name a competitor (found "${compHit[0]}")` });
      if (!hasTrigger) issues.push({ level: "warn", message: "no trigger word (tool/software/platform/provider/solution…) — may return no brands and look like invisibility" });
      if (p.intent !== "commercial") issues.push({ level: "warn", message: "discovery prompts are normally commercial intent" });
      break;
    case "competitor":
      if (!selfHit.length) issues.push({ level: "error", message: "competitor prompt must name your brand" });
      if (!compHit.length) issues.push({ level: "error", message: "competitor prompt must name at least one competitor" });
      if (!/recommend|which (one|should)|better|choose|pick/i.test(p.text)) issues.push({ level: "warn", message: "ask explicitly for a recommendation (\"which would you recommend?\")" });
      break;
    case "validation":
      if (!selfHit.length) issues.push({ level: "error", message: "validation prompt must name your brand" });
      if (!/^(does|do|can|is|are|will|has|have)\b/i.test(p.text.trim())) issues.push({ level: "warn", message: "validation prompts should be yes/no about one capability (\"Does X support Y?\")" });
      break;
    case "accuracy":
      if (!selfHit.length) issues.push({ level: "error", message: "accuracy prompt must name your brand" });
      break;
    case "sentiment":
      if (!selfHit.length) issues.push({ level: "error", message: "sentiment prompt must name your brand" });
      if (!/pros|cons|strength|weakness|like|dislike|review|complain|good|bad|downside/i.test(p.text)) issues.push({ level: "warn", message: "ask for pros and cons / strengths and weaknesses so claims can be labeled" });
      break;
    case "market_perception":
      if (selfHit.length || compHit.length) issues.push({ level: "error", message: "market perception prompt must not name any brand (\"Name your brand and it stops being market perception\")" });
      break;
  }

  if (/\b(why is .* the best|isn't .* the best|the leading|the #1)\b/i.test(p.text)) issues.push({ level: "warn", message: "biased wording — leads the answer toward what you hope to see" });
  if (!cfg.topics.some((t) => t.id === p.topicId)) issues.push({ level: "error", message: `unknown topic "${p.topicId}"` });
  return issues;
}

/** Stable short id derived from text + topic so re-imports don't duplicate. */
export function promptId(text: string, topicId: string): string {
  let h = 2166136261;
  const s = `${topicId}|${text.trim().toLowerCase()}`;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619) >>> 0;
  }
  return `p_${h.toString(16).padStart(8, "0")}`;
}
