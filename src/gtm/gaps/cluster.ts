/**
 * Claude names the problems; code keeps it honest. Evidence goes to Claude in batches inside a
 * data fence; the reply is validated with zod and every quote id must exist in the batch.
 * Fabricated ids are dropped, a cluster left with no real quotes is rejected, and the counts of
 * both are reported. Rival counts and sizes are computed by code from the evidence, never taken
 * from the model.
 */
import { z } from "zod";
import { askClaudeJson } from "../../llm/client.js";
import { clipped, GAPS_SYSTEM, type AskJson } from "./product.js";
import type { Evidence, ProblemCluster, ProductCard } from "./types.js";

export const ClusterSchema = z.object({
  clusters: z
    .array(
      z.object({
        label: clipped(200, 3),
        quoteIds: z.array(z.string().min(1).max(20)).min(1).max(80),
        who: clipped(200, 2),
        fit: z.object({ score: z.number().int().min(1).max(5), why: clipped(500, 0).default(""), cardLine: clipped(400, 0).default("") }),
        notFound: clipped(400, 0).default(""),
        cheapestTest: clipped(400, 0).default(""),
        /** The problem is real but has nothing to do with the product's category (a keyword collision). Dropped and counted. */
        offTopic: z.boolean().default(false),
      }),
    )
    .max(25),
});

export const MergeSchema = z.object({ groups: z.array(z.array(z.string().min(1).max(20)).min(2).max(25)).max(25) });

export interface ClusterOptions {
  model: string;
  ask?: AskJson;
  batchSize?: number;
  onProgress?: (m: string) => void;
}

export interface ClusterOutcome {
  clusters: ProblemCluster[];
  /** Quote ids Claude returned that were not in the evidence (dropped). */
  fabricatedQuotes: number;
  /** Clusters rejected because no quote survived. */
  rejectedClusters: number;
  /** Clusters Claude flagged as a word collision with another domain. */
  offTopicClusters: number;
  batches: number;
}

const fence = (s: string) => `<evidence-data>\n${s.replace(/<\/?evidence-data>/gi, "")}\n</evidence-data>`;

function cardText(card: ProductCard): string {
  return [`Product: ${card.name}: ${card.oneLiner}`, `Jobs: ${card.jobs.join("; ") || "unknown"}`, `Features (available today): ${card.features.join("; ") || "unknown"}`, `Limits (not available / coming soon): ${card.limits.join("; ") || "none stated"}`, `Pricing: ${card.pricing}`, `Payer: ${card.payer}`].join("\n");
}

function batchPrompt(batch: Evidence[], card: ProductCard): string {
  const lines = batch.map((e) => `[${e.id}] (${e.source}${e.date ? `, ${e.date}` : ""}${e.rival ? `, names ${e.rival}` : ""}) ${e.text}`).join("\n");
  return `Below is public evidence of problems people have (forum posts, questions, issues, reviews, search suggestions), each with an id in brackets, and a card describing a product.

Group the evidence into distinct PROBLEMS (not features, not sources). For each problem return:
- "label": the problem in the buyers' own words, one line, no marketing language
- "quoteIds": the ids of EVERY item that expresses this problem. Only ids that appear below. Never invent an id.
- "who": who has this problem, concretely (trade, role, size), from what the items say, not assumed
- "fit": "score" 1–5 for how well THIS product (card below) solves the problem today, "why" in one sentence, "cardLine": the exact card line the judgement rests on. A problem the card lists under Limits scores 1 or 2. Unknown stays low.
- "notFound": the evidence that would have changed your view and is absent (e.g. "no mention from teams over 20 people")
- "cheapestTest": the smallest real-world check of this gap (one post in a named community, five conversations with a named role, one small ad)
- "offTopic": true when the problem is unrelated to the product's category and reached this list through a word collision (e.g. "scheduling" cron jobs or thermostats for a meeting-booking product). Still list it, flagged, so it can be counted.

Leave out items that express no problem: praise ("what I like most…", "easy to use") is not a problem, and a product's strength is not a gap. Up to 12 problems. Return ONLY JSON: {"clusters": [{"label","quoteIds","who","fit":{"score","why","cardLine"},"notFound","cheapestTest","offTopic"}]}

PRODUCT CARD:
${cardText(card)}

${fence(lines)}`;
}

const tokens = (s: string) => new Set(s.toLowerCase().replace(/[^a-z0-9 ]+/g, " ").split(/\s+/).filter((w) => w.length > 3));
export function labelSimilarity(a: string, b: string): number {
  const A = tokens(a),
    B = tokens(b);
  if (!A.size || !B.size) return 0;
  let inter = 0;
  for (const t of A) if (B.has(t)) inter++;
  return inter / (A.size + B.size - inter);
}

export function rivalCounts(quoteIds: string[], byId: Map<string, Evidence>): Record<string, number> {
  const out: Record<string, number> = {};
  for (const id of quoteIds) {
    const r = byId.get(id)?.rival;
    if (r) out[r] = (out[r] ?? 0) + 1;
  }
  return out;
}

/** Merge two clusters: union of quotes, the label and judgement of the larger one. */
function merge(a: ProblemCluster, b: ProblemCluster, byId: Map<string, Evidence>): ProblemCluster {
  const [big, small] = a.quoteIds.length >= b.quoteIds.length ? [a, b] : [b, a];
  const quoteIds = [...new Set([...big.quoteIds, ...small.quoteIds])];
  return { ...big, quoteIds, rivalsBlamed: rivalCounts(quoteIds, byId), notFound: big.notFound || small.notFound, cheapestTest: big.cheapestTest || small.cheapestTest };
}

/** Code merge by label similarity, then (when there was more than one batch) one Claude pass to confirm same-problem groups. */
export async function mergeClusters(clusters: ProblemCluster[], byId: Map<string, Evidence>, opts: { ask?: AskJson; model: string; askClaude: boolean }): Promise<ProblemCluster[]> {
  let out: ProblemCluster[] = [];
  for (const c of clusters) {
    const i = out.findIndex((o) => labelSimilarity(o.label, c.label) >= 0.5);
    if (i >= 0) out[i] = merge(out[i], c, byId);
    else out.push(c);
  }
  out = out.map((c, i) => ({ ...c, id: `g${i + 1}` }));
  if (opts.askClaude && out.length > 1) {
    const ask = opts.ask ?? askClaudeJson;
    const prompt = `These problem labels came from separate batches of evidence. List groups of ids that describe the SAME problem (same pain, same person), so they can be merged. Ids not in any group stay separate. Return ONLY JSON {"groups": [["id","id"], ...]}; return {"groups": []} if none should merge.\n\n${fence(out.map((c) => `${c.id}: ${c.label} (${c.who})`).join("\n"))}`;
    try {
      const raw = await ask<unknown>(prompt, { model: opts.model, maxTokens: 800, system: GAPS_SYSTEM });
      const parsed = MergeSchema.safeParse(raw);
      if (parsed.success) {
        const ids = new Map(out.map((c) => [c.id, c]));
        const used = new Set<string>();
        for (const g of parsed.data.groups) {
          const members = g.filter((id) => ids.has(id) && !used.has(id)).map((id) => ids.get(id)!);
          if (members.length < 2) continue;
          let m = members[0];
          for (const other of members.slice(1)) m = merge(m, other, byId);
          for (const x of members) {
            used.add(x.id);
            ids.delete(x.id);
          }
          ids.set(m.id, m);
        }
        out = [...ids.values()];
      }
    } catch {
      /* merge confirmation is optional; keep the code merge */
    }
  }
  return out.map((c, i) => ({ ...c, id: `g${i + 1}` }));
}

export async function clusterEvidence(items: Evidence[], card: ProductCard, opts: ClusterOptions): Promise<ClusterOutcome> {
  const ask = opts.ask ?? askClaudeJson;
  const byId = new Map(items.map((e) => [e.id, e]));
  const size = opts.batchSize ?? 80;
  const raw: ProblemCluster[] = [];
  let fabricated = 0,
    rejected = 0,
    offTopic = 0,
    batches = 0,
    n = 0;
  for (let i = 0; i < items.length; i += size) {
    const batch = items.slice(i, i + size);
    const inBatch = new Set(batch.map((e) => e.id));
    batches++;
    opts.onProgress?.(`clustering ${i + 1}–${i + batch.length} of ${items.length}…`);
    const reply = await ask<unknown>(batchPrompt(batch, card), { model: opts.model, maxTokens: 6000, system: GAPS_SYSTEM });
    const parsed = ClusterSchema.safeParse(reply);
    if (!parsed.success) throw new Error(`Claude's clusters did not match the schema: ${parsed.error.issues.map((x) => `${x.path.join(".")} ${x.message}`).join("; ").slice(0, 300)}`);
    for (const c of parsed.data.clusters) {
      const real = [...new Set(c.quoteIds)].filter((id) => inBatch.has(id));
      fabricated += c.quoteIds.length - real.length;
      if (!real.length) {
        rejected++;
        continue;
      }
      if (c.offTopic) {
        offTopic++;
        continue;
      }
      raw.push({ id: `b${batches}-${++n}`, label: c.label.trim(), quoteIds: real, who: c.who.trim(), rivalsBlamed: rivalCounts(real, byId), fit: { score: c.fit.score, why: c.fit.why, cardLine: c.fit.cardLine }, notFound: c.notFound, cheapestTest: c.cheapestTest });
    }
  }
  const clusters = await mergeClusters(raw, byId, { ask: opts.ask, model: opts.model, askClaude: batches > 1 });
  return { clusters, fabricatedQuotes: fabricated, rejectedClusters: rejected, offTopicClusters: offTopic, batches };
}
