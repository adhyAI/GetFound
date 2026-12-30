/** Search phrases from the product card and the config. Pure. */
import type { Config } from "../../config/schema.js";
import type { ProductCard, Seeds } from "./types.js";

const MAX_JOBS = 6;
const MAX_RIVALS = 6;
const MAX_PHRASES = 40;

const norm = (s: string) => s.replace(/\s+/g, " ").trim().replace(/[.!?]+$/, "");
const uniq = (xs: string[]) => [...new Set(xs.map(norm).filter(Boolean))];

/** Strip "software"/"tool"/"platform" so "pm software for agencies" becomes "pm for agencies". */
export function categoryCore(category: string): string {
  return norm(category.replace(/\b(software|tools?|platforms?|apps?|solutions?|saas)\b/gi, " ")).replace(/\s+/g, " ").trim() || norm(category);
}

export function seedsFrom(card: ProductCard, cfg?: Config): Seeds {
  const category = norm(cfg?.category || card.oneLiner || card.name);
  const core = categoryCore(category);
  const jobs = uniq(card.jobs).slice(0, MAX_JOBS);
  const rivals = uniq([...(cfg?.competitors.map((c) => c.name) ?? []), ...card.rivalsNamed]).filter((r) => r.toLowerCase() !== card.name.toLowerCase()).slice(0, MAX_RIVALS);

  const phrases: string[] = [];
  for (const j of jobs) phrases.push(`is there a tool that ${j}`, `how do I ${j}`, `${j} frustrating`);
  for (const r of rivals) phrases.push(`${r} alternative`, `${r} too expensive`, `${r} missing feature`, `switched from ${r}`);
  phrases.push(`best ${core}`, `${core} recommendation`, `${core} problems`, `${core} spreadsheet`, `${core} manual process`);
  return { category, jobs, rivals, phrases: uniq(phrases).slice(0, MAX_PHRASES) };
}

/** Modifiers the suggestion collector appends to a seed. */
export const SUGGEST_MODIFIERS = ["problem", "not working", "alternative", "vs", "too expensive", "how to"] as const;
