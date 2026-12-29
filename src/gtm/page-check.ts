/**
 * Page check: could an AI crawler fetch this page, would it be chosen, and can an answer be
 * lifted from it? Three gates, in order. Whether the page beats the pages engines cite today
 * is a person's call; this reports the mechanical part.
 */
import { httpFetcher, parsePage, Robots, safeUrl, type Fetcher, type PageInfo } from "./html.js";

export const AI_BOTS = ["OAI-SearchBot", "ChatGPT-User", "PerplexityBot", "Claude-SearchBot", "Googlebot", "Bingbot"];
const VAGUE = new Set(["overview", "details", "more", "introduction", "summary", "features", "benefits", "conclusion", "about", "learn more", "why us", "solutions"]);

export interface PageCheckResult {
  url: string;
  status: number;
  local: boolean;
  fetched: string[];
  chosen: { title: string; description: string; outboundSources: number; dated: boolean; notes: string[] };
  lifted: string[];
  words: number;
  headings: number;
  tables: number;
  ok: boolean;
}

export function checkHtml(html: string, url?: string): { info: PageInfo; fetched: string[]; lifted: string[]; chosenNotes: string[] } {
  const info = parsePage(html, url);
  const fetched: string[] = [];
  const lifted: string[] = [];
  const chosenNotes: string[] = [];
  if (/noindex/i.test(info.robotsMeta)) fetched.push("marked noindex");
  const wordsUnderHeadings = info.headings.reduce((n, h) => n + (h.body ? h.body.split(/\s+/).length : 0), 0);
  if (wordsUnderHeadings < 150) fetched.push(`only ${wordsUnderHeadings} words under headings in the raw HTML; the text may need scripts to appear`);
  if (info.h1 !== 1) lifted.push(`does not have exactly one main heading (${info.h1})`);
  for (const h of info.headings) {
    if (!h.text) continue;
    if (VAGUE.has(h.text.toLowerCase().replace(/[ .:?!]+$/, ""))) lifted.push(`vague heading: "${h.text}"`);
    if (h.level === 2 && !h.body) lifted.push(`nothing under "${h.text}"`);
    const first = h.body.split("\n").find((x) => x.split(/\s+/).length > 3) ?? "";
    const sentence = first.split(/(?<=[.!?])\s/)[0] ?? "";
    if (h.level === 2 && sentence.split(/\s+/).length > 30) lifted.push(`first sentence over 30 words under "${h.text}"`);
    if (h.level === 2 && h.text.length > 90) lifted.push(`heading over 90 characters: "${h.text.slice(0, 60)}…"`);
  }
  if (!info.tables) lifted.push("no table (fine unless the page compares things)");
  if (!/\d/.test(info.text)) lifted.push("no numbers anywhere: nothing specific to lift");
  if (!info.title) chosenNotes.push("no title");
  else if (info.title.length > 65) chosenNotes.push(`title is ${info.title.length} characters and may be cut off`);
  if (!info.description) chosenNotes.push("no meta description");
  else if (info.description.length < 70 || info.description.length > 165) chosenNotes.push(`description is ${info.description.length} characters; aim for 70 to 165`);
  const outbound = info.links.filter((l) => !l.internal).length;
  if (!outbound) chosenNotes.push("no outside sources linked");
  if (!info.dated) chosenNotes.push("no visible date");
  if (!info.author) chosenNotes.push("no author");
  return { info, fetched, lifted, chosenNotes };
}

export async function pageCheck(url: string, fetcher: Fetcher = httpFetcher): Promise<PageCheckResult> {
  const u = safeUrl(/^https?:/i.test(url) ? url : `https://${url}`);
  if (!u) throw new Error(`Not a URL: ${url}`);
  const r = await fetcher(u.href);
  const local = ["localhost", "127.0.0.1"].includes(u.hostname);
  const base: PageCheckResult = { url: u.href, status: r.status, local, fetched: [], chosen: { title: "", description: "", outboundSources: 0, dated: false, notes: [] }, lifted: [], words: 0, headings: 0, tables: 0, ok: false };
  if (r.status !== 200) {
    base.fetched.push(`the page answers ${r.status || "nothing"}${r.error ? ` (${r.error})` : ""}. Nothing else matters until it is live.`);
    return base;
  }
  const { info, fetched, lifted, chosenNotes } = checkHtml(r.body, u.href);
  const robotsRes = await fetcher(u.origin + "/robots.txt");
  if (robotsRes.status === 200) {
    const rp = new Robots(robotsRes.body);
    const blocked = AI_BOTS.filter((b) => !rp.canFetch(b, u.pathname + u.search));
    if (blocked.length) fetched.unshift("robots.txt blocks " + blocked.join(", "));
  } else if (robotsRes.status >= 500) fetched.unshift(`robots.txt answers ${robotsRes.status}, so crawlers may stay away`);
  if (/noindex/i.test(r.xRobots)) fetched.push("noindex in the response headers");
  if (info.canonical) {
    const c = safeUrl(info.canonical, u.href);
    if (c && c.pathname.replace(/\/$/, "") !== u.pathname.replace(/\/$/, "")) fetched.push(`canonical points to ${info.canonical}`);
  }
  if (r.redirected && r.url !== u.href) fetched.push(`redirects to ${r.url}; link and submit the final address`);
  return {
    ...base,
    fetched,
    chosen: { title: info.title, description: info.description, outboundSources: info.links.filter((l) => !l.internal).length, dated: info.dated, notes: chosenNotes },
    lifted,
    words: info.words,
    headings: info.headings.length,
    tables: info.tables,
    ok: fetched.length === 0,
  };
}

export function renderPageCheck(r: PageCheckResult): string {
  const L = [r.url];
  if (r.local) L.push("  This is a local copy. Check the public address too.");
  if (r.status !== 200) {
    L.push(`  Fetched: NO. ${r.fetched[0]}`);
    return L.join("\n");
  }
  L.push("  Fetched: " + (r.fetched.length ? "CHECK" : "yes"));
  for (const x of r.fetched) L.push(`    - ${x}`);
  L.push(`  Chosen: judge this yourself against the pages engines cite today. Title: ${JSON.stringify(r.chosen.title)}. Description: ${JSON.stringify(r.chosen.description)}. ${r.chosen.outboundSources} outside sources, ${r.chosen.dated ? "dated" : "no date"}.`);
  for (const x of r.chosen.notes) L.push(`    - ${x}`);
  L.push(`  Lifted: ${r.words} words, ${r.headings} headings, ${r.tables} table(s)`);
  for (const x of r.lifted) L.push(`    - ${x}`);
  return L.join("\n");
}
