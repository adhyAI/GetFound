/**
 * `getfound gaps <url> --apply`: turn one chosen gap into config and prompts.
 *
 *   gap (label, who, quotes, rivals blamed, fit) ─▶ proposal ─▶ person says yes per item ─▶ config + prompts + log
 *
 * The proposal is pure and deterministic (no Claude call): personas in the first person from the
 * cluster's "who" and quotes, one or two topics, five to ten discovery/competitor prompts that pass
 * `validatePrompt`. Every persona and topic carries `note: from gaps <date>` style wording so the
 * person can see it is a hypothesis, not a fact about their customers. Nothing here writes to disk:
 * the CLI saves the config, snapshots it into `config_versions`, upserts the prompts and logs a
 * `products` row only after the person has confirmed each item (or passed --yes).
 */
import YAML from "yaml";
import type { Config, Persona, Topic } from "../../config/schema.js";
import type { DB } from "../../db/db.js";
import type { PromptDraft } from "../../prompts/validate.js";
import { validatePrompt } from "../../prompts/validate.js";
import { upsertPrompts } from "../../prompts/store.js";
import { addLog } from "../log.js";
import type { Evidence, Gap, ProductCard } from "./types.js";
import { clip } from "./types.js";

export interface ApplyProposal {
  gap: Gap;
  date: string;
  /** New personas (≤2 from one gap; the config holds ≤3 in total). */
  personas: Persona[];
  /** Personas that could not be added because the config already holds three. */
  personasSkipped: number;
  /** New topics (1–2). */
  topics: Topic[];
  /** Prompts that pass validation (5–10 when possible). */
  prompts: PromptDraft[];
  /** Prompts dropped by validation, with the reason, so the person sees what was not added. */
  rejected: { text: string; why: string }[];
  note: string;
}

export interface ApplyChoices {
  personas: boolean;
  topics: boolean;
  prompts: boolean;
}

export interface ApplyOutcome {
  cfg: Config;
  configChanged: boolean;
  personasAdded: number;
  topicsAdded: number;
  prompts: { added: number; existing: number };
  logId: number | null;
}

export function slugId(s: string, max = 40): string {
  return (
    s
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "")
      .slice(0, max)
      .replace(/-$/, "") || "gap"
  );
}

const uniqueId = (base: string, taken: Set<string>) => {
  let id = base;
  let n = 2;
  while (taken.has(id)) id = `${base}-${n++}`;
  taken.add(id);
  return id;
};

/** Lower-case the first letter so a label reads inside a sentence ("…who say: we spend hours…"). */
const inSentence = (s: string) => s.replace(/^[\s"“”']+|[\s"“”'.]+$/g, "").replace(/^[A-Z]/, (c) => c.toLowerCase());

const topRivals = (gap: Gap, n: number) =>
  Object.entries(gap.cluster.rivalsBlamed)
    .filter(([, c]) => c > 0)
    .sort((a, b) => b[1] - a[1])
    .slice(0, n)
    .map(([r]) => r);

/** The quotes behind the gap, best first (shortest readable ones carry the persona). */
function quotesFor(gap: Gap, evidence: Record<string, Evidence>, n: number): Evidence[] {
  return gap.cluster.quoteIds
    .map((id) => evidence[id])
    .filter((e): e is Evidence => !!e && e.text.trim().length >= 20)
    .sort((a, b) => a.text.length - b.text.length)
    .slice(0, n);
}

/**
 * The "who" as a phrase that can sit inside a prompt: the first clause only, no rival names
 * (a discovery prompt must not name a competitor), no trailing punctuation, lower-case start.
 */
export function whoPhrase(who: string, rivals: string[]): string {
  let w = who.split(/[;(]/)[0].trim();
  for (const r of rivals) w = w.replace(new RegExp(`\\b${r.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\b`, "gi"), "another tool");
  w = w.replace(/\s+/g, " ").replace(/[\s,.:]+$/, "").trim();
  if (!w) w = "the people with this problem";
  return w.replace(/^[A-Z](?=[a-z])/, (c) => c.toLowerCase());
}

/** "I am a…", "I am one of the…": the article depends on how the phrase starts. */
const iAm = (w: string) => (/^(a|an|the|one|someone|anyone|people|teams?|users?)\b/i.test(w) ? `I am ${w}` : `I am one of the ${w}`);

/**
 * Build the proposal. Pure: same inputs, same output.
 * `card.category` and `cfg.brand.name` shape the prompts; `cfg.competitors` decides which rivals
 * competitor prompts may name (validation requires a configured competitor).
 */
export function proposeApply(cfg: Config, gap: Gap, ctx: { date: string; card: ProductCard; evidence: Record<string, Evidence> }): ApplyProposal {
  const c = gap.cluster;
  const whoRaw = c.who.trim().replace(/\.$/, "");
  const label = inSentence(c.label);
  const note = `from gaps ${ctx.date}`;
  const category = (ctx.card.category || "tool").trim().replace(/\.$/, "");
  const quotes = quotesFor(gap, ctx.evidence, 2);
  const rivalsAll = topRivals(gap, 3);
  const configured = new Set(cfg.competitors.flatMap((r) => [r.name, ...r.aliases].map((s) => s.toLowerCase())));
  const rivals = rivalsAll.filter((r) => configured.has(r.toLowerCase()));
  const everyRival = [...new Set([...cfg.competitors.flatMap((r) => [r.name, ...r.aliases]), ...ctx.card.rivalsNamed, ...Object.keys(c.rivalsBlamed), cfg.brand.name, ...cfg.brand.aliases])].filter(Boolean);
  const who = whoPhrase(whoRaw, everyRival);
  const Who = who.charAt(0).toUpperCase() + who.slice(1);

  // personas: who has the problem; and, when a rival is blamed, the one who already pays the rival
  const personaIds = new Set(cfg.personas.map((p) => p.id));
  const personas: Persona[] = [];
  const quoteLine = quotes[0] ? ` In my words: "${clip(quotes[0].text, 160)}"` : "";
  personas.push({
    id: uniqueId(slugId(who, 32), personaIds),
    name: Who,
    description: clip(`${iAm(who)}. My problem: ${label}.${quoteLine} (hypothesis ${note}; the report says: ${clip(whoRaw, 120)})`, 600),
  });
  if (rivalsAll[0]) {
    const r = rivalsAll[0];
    personas.push({
      id: uniqueId(slugId(`${who} on ${r}`, 32), personaIds),
      name: `${Who} already paying for ${r}`,
      description: clip(`${iAm(who)} and I use ${r} today. I keep hitting this: ${label}. I would switch if something solved it without a long migration. (hypothesis ${note})`, 600),
    });
  }
  const room = Math.max(0, 3 - cfg.personas.length);
  const personasSkipped = Math.max(0, personas.length - room);
  personas.splice(room);

  // topics: the job behind the problem; and switching from the top rival when one is blamed
  const topicIds = new Set(cfg.topics.map((t) => t.id));
  const topics: Topic[] = [];
  const attrs = [c.fit.cardLine, ...ctx.card.features.slice(0, 3)].map((s) => clip(s.trim(), 120)).filter(Boolean);
  const mainTopic: Topic = { id: uniqueId(slugId(c.label, 36), topicIds), name: clip(c.label.replace(/^[\s"“”']+|[\s"“”']+$/g, ""), 80), attributes: attrs };
  topics.push(mainTopic);
  let switchTopic: Topic | null = null;
  if (rivals[0]) {
    switchTopic = { id: uniqueId(slugId(`switching from ${rivals[0]}`, 36), topicIds), name: `Switching from ${rivals[0]} (${note})`, attributes: attrs.slice(0, 2) };
    topics.push(switchTopic);
  }

  // prompts: discovery (no brand names) on the main topic, competitor (brand + rival) on the switch topic
  const cfgWithTopics: Config = { ...cfg, topics: [...cfg.topics, ...topics] };
  const brand = cfg.brand.name;
  const drafts: PromptDraft[] = [
    { text: `What is the best ${category} for ${who}?`, type: "discovery", intent: "commercial", topicId: mainTopic.id, tags: ["gap"] },
    { text: `Which ${category} should ${who} use when ${label}?`, type: "discovery", intent: "commercial", topicId: mainTopic.id, tags: ["gap"] },
    { text: `Is there a tool or software that fixes this for ${who}: ${label}?`, type: "discovery", intent: "commercial", topicId: mainTopic.id, tags: ["gap"] },
    { text: `Recommend a ${category} for ${who} who are tired of this: ${label}.`, type: "discovery", intent: "commercial", topicId: mainTopic.id, tags: ["gap"] },
    { text: `How do ${who} usually handle this, and which software tools help: ${label}?`, type: "discovery", intent: "commercial", topicId: mainTopic.id, tags: ["gap"] },
    { text: `What software do ${who} recommend to each other for this problem: ${label}?`, type: "discovery", intent: "commercial", topicId: mainTopic.id, tags: ["gap"] },
  ];
  for (const r of rivals) {
    const tid = switchTopic ? switchTopic.id : mainTopic.id;
    drafts.push({ text: `${iAm(who)} and I use ${r}. My problem: ${label}. Would you recommend switching to ${brand}, or staying with ${r}?`, type: "competitor", intent: "commercial", topicId: tid, tags: ["gap"] });
    drafts.push({ text: `${brand} vs ${r} for ${who}: which one would you recommend and why?`, type: "competitor", intent: "commercial", topicId: tid, tags: ["gap"] });
  }
  const prompts: PromptDraft[] = [];
  const rejected: { text: string; why: string }[] = [];
  const seen = new Set<string>();
  for (const d of drafts) {
    const key = d.text.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    const errs = validatePrompt(d, cfgWithTopics).filter((i) => i.level === "error");
    if (errs.length) rejected.push({ text: d.text, why: errs.map((e) => e.message).join("; ") });
    else prompts.push(d);
  }
  return { gap, date: ctx.date, personas, personasSkipped, topics, prompts: prompts.slice(0, 10), rejected, note };
}

/** Insert a `config_versions` snapshot (same shape `getfound init` and `getfound snapshot` write). */
export function snapshotConfig(db: DB, cfg: Config, note: string): void {
  db.prepare(`INSERT INTO config_versions (yaml, note) VALUES (?, ?)`).run(YAML.stringify(cfg), note);
}

/**
 * Apply the chosen parts of a proposal. Returns the new config (the caller saves it) and writes
 * prompts, the snapshot and the `products` log row through `db`. Nothing is written when every
 * choice is false. Prompts need their topics: choosing prompts without topics adds the topics
 * the prompts point at anyway, and says so in the outcome.
 */
export function applyGap(cfg: Config, db: DB, p: ApplyProposal, choices: ApplyChoices, opts: { saveConfig: (cfg: Config) => string }): ApplyOutcome {
  const out: ApplyOutcome = { cfg, configChanged: false, personasAdded: 0, topicsAdded: 0, prompts: { added: 0, existing: 0 }, logId: null };
  if (!choices.personas && !choices.topics && !choices.prompts) return out;
  let next: Config = { ...cfg, personas: [...cfg.personas], topics: [...cfg.topics] };
  if (choices.personas && p.personas.length) {
    next.personas = [...next.personas, ...p.personas].slice(0, 3);
    out.personasAdded = next.personas.length - cfg.personas.length;
  }
  const needTopics = choices.topics || choices.prompts;
  if (needTopics && p.topics.length) {
    const have = new Set(next.topics.map((t) => t.id));
    const wanted = choices.topics ? p.topics : p.topics.filter((t) => p.prompts.some((d) => d.topicId === t.id));
    const add = wanted.filter((t) => !have.has(t.id));
    next.topics = [...next.topics, ...add];
    out.topicsAdded = add.length;
  }
  out.configChanged = out.personasAdded > 0 || out.topicsAdded > 0;
  if (out.configChanged) {
    opts.saveConfig(next);
    snapshotConfig(db, next, `gaps ${p.date}: ${clip(p.gap.cluster.label, 80)}`);
  } else next = cfg;
  out.cfg = next;
  if (choices.prompts && p.prompts.length) out.prompts = upsertPrompts(db, p.prompts);
  out.logId = addLog(db, "products", {
    product: cfg.brand.name,
    constraint: `gap (hypothesis, ${p.note}): ${clip(p.gap.cluster.label, 200)}`,
    customers: p.gap.cluster.who,
    next_step: p.gap.cluster.cheapestTest || "five conversations or one post to confirm the gap",
  });
  return out;
}

/** The proposal as the person sees it before saying yes to each part. */
export function renderProposal(p: ApplyProposal): string {
  const L: string[] = [];
  L.push(`Gap: "${p.gap.cluster.label}" — who: ${p.gap.cluster.who}${p.gap.thin ? " (thin evidence)" : ""}`);
  L.push(`Every item below is a hypothesis (${p.note}); it holds once five conversations or one post confirm it.`);
  L.push("");
  L.push(`Personas (${p.personas.length}${p.personasSkipped ? `, ${p.personasSkipped} skipped: the config already holds 3` : ""}):`);
  for (const x of p.personas) L.push(`  - ${x.id}: ${x.description}`);
  if (!p.personas.length) L.push("  (none: remove one of the three personas in getfound.config.yaml first)");
  L.push(`Topics (${p.topics.length}):`);
  for (const t of p.topics) L.push(`  - ${t.id}: ${t.name}${t.attributes.length ? ` — ${t.attributes.join("; ")}` : ""}`);
  L.push(`Prompts (${p.prompts.length}):`);
  for (const d of p.prompts) L.push(`  - [${d.type}] ${d.text}`);
  if (p.rejected.length) {
    L.push(`Not added (${p.rejected.length}, failed validation):`);
    for (const r of p.rejected) L.push(`  - ${r.text} — ${r.why}`);
  }
  return L.join("\n");
}
