/** Search phrases from the product card and the config. Pure. */
import type { Config } from "../../config/schema.js";
import { contentWords, type ProductCard, type Seeds } from "./types.js";

const MAX_JOBS = 6;
const MAX_RIVALS = 6;
const MAX_PHRASES = 30;
const MAX_QUESTIONS = 12;

const norm = (s: string) => s.replace(/\s+/g, " ").trim().replace(/[.!?]+$/, "");
const uniq = (xs: string[]) => [...new Set(xs.map(norm).filter(Boolean))];

/** Strip "software"/"tool"/"platform" so "pm software for agencies" becomes "pm for agencies". */
export function categoryCore(category: string): string {
  return norm(category.replace(/\b(software|tools?|platforms?|apps?|solutions?|saas)\b/gi, " ")).replace(/\s+/g, " ").trim() || norm(category);
}

/** "let people book a time with me without emailing back and forth" → "book time emailing" (what a keyword API can match). */
export function nugget(job: string, n = 3): string {
  return contentWords(job).slice(0, n).join(" ");
}

export function seedsFrom(card: ProductCard, cfg?: Config): Seeds {
  const category = norm(cfg?.category || card.category || card.oneLiner || card.name);
  const core = categoryCore(category);
  const jobs = uniq(card.jobs).slice(0, MAX_JOBS);
  const rivals = uniq([...(cfg?.competitors.map((c) => c.name) ?? []), ...card.rivalsNamed]).filter((r) => r.toLowerCase() !== card.name.toLowerCase()).slice(0, MAX_RIVALS);

  const phrases: string[] = [];
  for (const r of rivals) phrases.push(`${r} alternative`, `${r} pricing`, `switched from ${r}`);
  phrases.push(`${core} alternative`, `best ${core}`, `${core} recommendation`, `${core} spreadsheet`);
  for (const j of jobs) {
    const k = nugget(j);
    if (k) phrases.push(k, `${k} tool`);
  }
  const questions: string[] = [];
  for (const j of jobs) questions.push(`is there a tool that ${j}`, `how do I ${j}`);
  for (const r of rivals.slice(0, 3)) questions.push(`${r} too expensive`, `${r} missing feature`);
  return { category, core, jobs, rivals, phrases: uniq(phrases).slice(0, MAX_PHRASES), questions: uniq(questions).slice(0, MAX_QUESTIONS) };
}

/** Modifiers the suggestion collector appends to a seed. */
export const SUGGEST_MODIFIERS = ["problem", "not working", "alternative", "vs", "too expensive", "how to"] as const;
