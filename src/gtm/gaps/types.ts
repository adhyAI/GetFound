/**
 * Gap finder: start from public evidence of pain, cluster it into problems, match the problems to
 * what the product can do. Everything here is data the collectors fetched; nothing is invented.
 *
 *   url ─▶ ProductCard ─▶ Seeds ─▶ collectors (HTTP, Chrome) ─▶ Evidence[] ─▶ clusters ─▶ scored gaps
 */
import { createHash } from "node:crypto";

export const HTTP_SOURCES = ["hn", "stackexchange", "github", "reddit", "appstore", "suggest"] as const;
export const CHROME_SOURCES = ["g2", "capterra", "trustpilot", "producthunt"] as const;
export const SOURCES = [...HTTP_SOURCES, ...CHROME_SOURCES] as const;
export type SourceId = (typeof SOURCES)[number];
export const isSource = (s: string): s is SourceId => (SOURCES as readonly string[]).includes(s);

/** Same vocabulary as engine executions: `empty` is a real answer with nothing in it, not a failure. */
export type CollectorStatus = "ok" | "empty" | "blocked" | "selector_miss" | "error";
export const FAILED_STATUSES: CollectorStatus[] = ["blocked", "selector_miss", "error"];

export interface Evidence {
  /** sha1(source|url|text) prefix: stable across runs, so re-runs never duplicate. */
  id: string;
  source: SourceId;
  url: string;
  author?: string;
  /** YYYY-MM-DD when the source gives one. Suggestions and some review pages have none. */
  date?: string;
  text: string;
  title?: string;
  /** Source-native weight: HN points, SE score, GitHub reactions, Reddit score, 1–5 stars. */
  weight?: number;
  /** Rival named in the item (configured competitor or one the product card names). */
  rival?: string;
  /** The seed phrase that found it. */
  seed: string;
}

export interface CollectorResult {
  source: SourceId;
  status: CollectorStatus;
  items: Evidence[];
  /** Why it is empty/blocked/errored, in one line, for the Sources table. */
  note?: string;
  /** Requests made. */
  queries: number;
}

/** What the product is, from its own site. Fit is judged only against this. */
export interface ProductCard {
  name: string;
  oneLiner: string;
  /** Market category in a few words ("scheduling software"); the config's category wins when one exists. */
  category: string;
  /** Jobs the buyer hires it for, as verbs ("send proposals that get signed"). */
  jobs: string[];
  features: string[];
  /** Things it does not do, including "coming soon". */
  limits: string[];
  pricing: string;
  /** Who pays: businesses, consumers, both, unknown. */
  payer: string;
  /** Rivals the site itself names (compare pages, "alternative to"). */
  rivalsNamed: string[];
  /** Pages the card was read from. */
  sources: string[];
}

export interface Seeds {
  category: string;
  /** Category without "software/tool/platform": what people type. */
  core: string;
  jobs: string[];
  rivals: string[];
  /** Short search phrases (2–5 words) for keyword APIs, in priority order. */
  phrases: string[];
  /** Natural-language questions for forums that handle them (Reddit). */
  questions: string[];
}

export interface ProblemCluster {
  id: string;
  /** The problem in buyers' words, one line. */
  label: string;
  /** Evidence ids supporting it. Every id must exist in the evidence set. */
  quoteIds: string[];
  /** Who has it, concretely ("freelance designers", "ops leads at 20–200 person SaaS"). */
  who: string;
  rivalsBlamed: Record<string, number>;
  fit: { score: number; why: string; cardLine: string };
  /** The evidence that would have changed the picture and was not found. */
  notFound: string;
  cheapestTest: string;
}

export interface GapScore {
  evidence: number;
  spread: number;
  recency: number;
  rivalBlame: number;
  fit: number;
  total: number;
  /** Counts behind the parts. */
  n: number;
  sources: number;
  dated: number;
  recent: number;
  undated: number;
}

export interface Gap {
  cluster: ProblemCluster;
  score: GapScore | null;
  /** Fewer than MIN_EVIDENCE items: shown, never ranked. */
  thin: boolean;
}

export const MIN_EVIDENCE = 5;

export function evidenceId(source: string, url: string, text: string): string {
  return createHash("sha1").update(`${source}|${url}|${text.replace(/\s+/g, " ").trim().toLowerCase()}`).digest("hex").slice(0, 12);
}

/** Keep quotes short enough to read and long enough to mean something. */
export function clip(s: string, n = 600): string {
  const t = s.replace(/\s+/g, " ").trim();
  return t.length > n ? t.slice(0, n - 1) + "…" : t;
}

export function stripHtml(s: string): string {
  return s
    .replace(/<[^>]+>/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#x27;|&#39;/g, "'")
    .replace(/&nbsp;/g, " ")
    .replace(/&#x([0-9a-f]+);/gi, (_, h) => String.fromCodePoint(parseInt(h, 16)))
    .replace(/&#(\d+);/g, (_, d) => String.fromCodePoint(Number(d)))
    .replace(/\s+/g, " ")
    .trim();
}

const STOP = new Set("a an the and or of to for with without in on at by from into my me our your their his her its is are be been was were do does did how what which who when where why can could should would will i we you they it this that these those there here than then so as if not no any all some more most much many very just like get got make made need want let people someone something anything every each one two also about over under up down out off tool tools software app apps platform service solution system use using used way best free online new good better".split(" "));
/** Content words of a phrase (what a keyword search actually matches). */
export function contentWords(s: string): string[] {
  return [...new Set(s.toLowerCase().replace(/[^a-z0-9 ]+/g, " ").split(/\s+/).filter((w) => w.length > 2 && !STOP.has(w)))];
}

/**
 * Does the item speak to its seed? Keyword APIs return loose matches for long phrases; keep an
 * item when it names a rival or carries at least two content words of the seed (one when the seed
 * has only one). Suggestions are derived from the query itself and always pass.
 */
export function relevant(e: Evidence, rivals: string[]): boolean {
  if (e.source === "suggest" || e.source === "appstore") return true;
  if (e.rival || rivalIn(`${e.title ?? ""} ${e.text}`, rivals)) return true;
  const words = contentWords(e.seed);
  if (!words.length) return true;
  const hay = `${e.title ?? ""} ${e.text}`.toLowerCase();
  const hits = words.filter((w) => hay.includes(w)).length;
  return hits >= Math.min(2, words.length);
}

export function isoDate(v: string | number | undefined | null): string | undefined {
  if (v === undefined || v === null || v === "") return undefined;
  const d = typeof v === "number" ? new Date(v < 1e12 ? v * 1000 : v) : new Date(v);
  return Number.isNaN(d.getTime()) ? undefined : d.toISOString().slice(0, 10);
}

/** First rival whose name appears as a word in the text. */
export function rivalIn(text: string, rivals: string[]): string | undefined {
  const t = text.toLowerCase();
  for (const r of rivals) {
    const n = r.toLowerCase().trim();
    if (!n) continue;
    const re = new RegExp(`(^|[^a-z0-9])${n.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}([^a-z0-9]|$)`, "i");
    if (re.test(t)) return r;
  }
  return undefined;
}
