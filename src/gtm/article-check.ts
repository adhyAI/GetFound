/**
 * Mechanical checks on a Markdown article before a human reviews it. It cannot tell whether a
 * fact is true; it catches missing front matter, a slow opening, empty table cells, vague link
 * text, numbers without sources, undisclosed referral links, filler wording and placeholders.
 */

export interface ArticleCheck {
  fix: string[];
  look: string[];
  words: number;
  sources: number;
  ownLinks: number;
  pictures: number;
  table: boolean;
  ready: boolean;
  frontMatter: Record<string, string>;
}

export const FRONT_MATTER_KEYS = ["title", "description", "slug", "author", "published", "updated", "question", "sources_checked"];
const FILLER = ["game-changer", "game changer", "in today's", "delve", "unlock", "seamless", "leverage", "revolutioniz", "cutting-edge", "ever-evolving", "it's important to note", "in conclusion", "let that sink in", "here's the thing"];

export function checkArticle(markdown: string, site = ""): ArticleCheck {
  const fix: string[] = [];
  const look: string[] = [];
  const m = markdown.replace(/^\uFEFF/, "").match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n([\s\S]*)$/);
  const fm: Record<string, string> = {};
  let body = markdown;
  if (!m) fix.push("Add front matter between --- lines (title, description, slug, author, published, updated, question, sources_checked).");
  else {
    for (const line of m[1].split(/\r?\n/)) {
      const i = line.indexOf(":");
      if (i > 0) fm[line.slice(0, i).trim()] = line.slice(i + 1).trim().replace(/^["']|["']$/g, "");
    }
    body = m[2];
    for (const k of FRONT_MATTER_KEYS) if (!fm[k]) fix.push(`Front matter is missing: ${k}`);
    if ((fm.title ?? "").length > 65) look.push(`Title is ${fm.title.length} characters and may be cut off`);
    const d = (fm.description ?? "").length;
    if (d < 70 || d > 165) look.push(`Description is ${d} characters. Aim for 70 to 165`);
  }
  if ((body.match(/^# /gm) || []).length > 1) fix.push("More than one main heading");
  if ((body.match(/^## /gm) || []).length < 2) look.push("Fewer than two sections");
  const paras = body.split(/\n\s*\n/).map((p) => p.trim()).filter(Boolean);
  const prose = paras.filter((p) => !/^[#|!>\-*<\d]/.test(p));
  const wc = (s: string) => s.split(/\s+/).filter(Boolean).length;
  if (prose.length && wc(prose[0]) > 75) fix.push(`The first paragraph is ${wc(prose[0])} words. Answer in 40 to 60`);
  for (const p of prose) if (wc(p) > 110) look.push("Long paragraph: " + p.split(/\s+/).slice(0, 8).join(" ") + "...");
  const tableRows = body.split(/\r?\n/).filter((l) => /^\|.+\|$/.test(l.trim()));
  if (!tableRows.length) look.push("No table. Fine unless the reader is comparing things");
  if (tableRows.some((r) => /\|\s*\|/.test(r) && !/^\|[\s:-]+\|$/.test(r.replace(/\|[\s:-]*(?=\|)/g, "|")))) fix.push("A table has an empty cell: write \"Not published\" instead");
  const images = [...body.matchAll(/!\[(.*?)\]\((.*?)\)/g)];
  if (!images.length) look.push("No picture. Add one only if it shows something words can't");
  for (const [, alt, src] of images) if (alt.length < 15) fix.push(`Picture needs real alt text: ${src}`);
  const links = [...body.matchAll(/(?<!!)\[(.+?)\]\((\S+?)\)/g)].map((x) => ({ text: x[1], url: x[2] }));
  const inside = links.filter((l) => l.url.startsWith("/") || (site && l.url.includes(site))).map((l) => l.url);
  const out = links.filter((l) => /^https?:/.test(l.url) && !inside.includes(l.url)).map((l) => l.url);
  if (new Set(out).size < 3) look.push(`Only ${new Set(out).size} outside sources`);
  if (new Set(inside).size < 2) look.push(`Only ${new Set(inside).size} links to our own pages`);
  for (const l of links) if (["here", "click here", "this", "link", "read more"].includes(l.text.toLowerCase())) fix.push(`Link words say nothing: [${l.text}](${l.url})`);
  if (/[?&](ref|via|aff|sid1|partner)=|\/go\//.test(body) && !/commission|affiliate|paid partner|sponsored/i.test(body.slice(0, 1800))) fix.push("Referral link without a disclosure near the top");
  for (const line of body.split(/\r?\n/)) {
    if (/(\d+%|\$\s?\d|\b\d{2,}\s+(percent|times|companies|users|people))/.test(line) && !line.includes("](") && !/^[#!]/.test(line)) look.push("Number without a link on the same line: " + line.trim().slice(0, 80));
  }
  const em = (body.match(/—/g) || []).length;
  if (em) fix.push(`${em} em dashes`);
  const lower = body.toLowerCase();
  for (const w of FILLER) if (lower.includes(w)) fix.push(`Filler wording: ${w}`);
  if (/\bwe (tested|used|interviewed|surveyed|measured)\b/i.test(body)) look.push("Says we tested, used or asked. Confirm it really happened");
  if (/TODO|TBD|\[(name|link|date|x)\]|lorem/i.test(body)) fix.push("Unfinished placeholder");
  return { fix, look, words: wc(body), sources: new Set(out).size, ownLinks: new Set(inside).size, pictures: images.length, table: tableRows.length > 0, ready: fix.length === 0, frontMatter: fm };
}

export function renderArticleCheck(r: ArticleCheck): string {
  const L = [...r.fix.map((x) => `FIX   ${x}`), ...r.look.map((x) => `LOOK  ${x}`)];
  L.push("", `${r.words} words, ${r.sources} sources, ${r.ownLinks} own links, ${r.pictures} pictures, ${r.table ? "a" : "no"} table. ${r.ready ? "Ready for a human reviewer" : "Not ready"}.`);
  return L.join("\n");
}
