import type { DB } from "../db/db.js";
import type { RunFacts } from "./compute.js";

export interface RunFilter {
  from?: string; // YYYY-MM-DD inclusive
  to?: string; // inclusive
  topicId?: string;
  tag?: string;
  engine?: string;
  personaId?: string; // '' = baseline only
  region?: string;
  promptType?: string;
  intent?: string;
  promptId?: string;
  /** Include answers that were still growing at the timeout (stored truncated = 1). Default false. */
  includeTruncated?: boolean;
}

export interface RunRow extends RunFacts {
  executionId: number;
  promptId: string;
  topicId: string;
  promptType: string;
  intent: string;
  tags: string[];
  runDate: string;
  region: string;
  personaId: string;
  citations: { url: string; domain: string; category: string }[];
}

function where(f: RunFilter): { sql: string; args: any[] } {
  const w: string[] = ["e.status = 'ok'"];
  const a: any[] = [];
  if (!f.includeTruncated) w.push("e.truncated = 0");
  if (f.from) (w.push("e.run_date >= ?"), a.push(f.from));
  if (f.to) (w.push("e.run_date <= ?"), a.push(f.to));
  if (f.topicId) (w.push("p.topic_id = ?"), a.push(f.topicId));
  if (f.engine) (w.push("e.engine = ?"), a.push(f.engine));
  if (f.personaId !== undefined) (w.push("e.persona_id = ?"), a.push(f.personaId));
  if (f.region) (w.push("e.region = ?"), a.push(f.region));
  if (f.promptType) (w.push("p.type = ?"), a.push(f.promptType));
  if (f.intent) (w.push("p.intent = ?"), a.push(f.intent));
  if (f.promptId) (w.push("p.id = ?"), a.push(f.promptId));
  return { sql: w.join(" AND "), args: a };
}

/** Load runs with their mentions and citations, mapping topic/type/intent/tags from the CURRENT prompt library. */
export function loadRuns(db: DB, f: RunFilter = {}): RunRow[] {
  const { sql, args } = where(f);
  const ex = db
    .prepare(
      `SELECT e.id, e.prompt_id, e.engine, e.run_date, e.region, e.persona_id, p.topic_id, p.type, p.intent, p.tags
       FROM executions e JOIN prompts p ON p.id = e.prompt_id WHERE ${sql} ORDER BY e.run_date, e.id`,
    )
    .all(...args) as any[];
  if (!ex.length) return [];
  const ids = ex.map((r) => r.id);
  const ph = ids.map(() => "?").join(",");
  const ments = db.prepare(`SELECT execution_id, brand, position FROM mentions WHERE execution_id IN (${ph}) ORDER BY position`).all(...ids) as any[];
  const cits = db.prepare(`SELECT execution_id, url, domain, category FROM citations WHERE execution_id IN (${ph}) ORDER BY position`).all(...ids) as any[];
  const mBy = new Map<number, string[]>();
  for (const m of ments) (mBy.get(m.execution_id) ?? mBy.set(m.execution_id, []).get(m.execution_id)!).push(m.brand);
  const cBy = new Map<number, any[]>();
  for (const c of cits) (cBy.get(c.execution_id) ?? cBy.set(c.execution_id, []).get(c.execution_id)!).push(c);
  const rows: RunRow[] = ex.map((r) => ({
    executionId: r.id,
    promptId: r.prompt_id,
    topicId: r.topic_id,
    promptType: r.type,
    intent: r.intent,
    tags: JSON.parse(r.tags),
    runDate: r.run_date,
    region: r.region,
    personaId: r.persona_id,
    engine: r.engine,
    brands: mBy.get(r.id) ?? [],
    citations: cBy.get(r.id) ?? [],
    citationCategories: (cBy.get(r.id) ?? []).map((c: any) => c.category),
  }));
  return f.tag ? rows.filter((r) => r.tags.includes(f.tag!)) : rows;
}

export function loadClaims(db: DB, f: RunFilter = {}): { engine: string; brand: string; polarity: string; theme: string; text: string; runDate: string }[] {
  const { sql, args } = where(f);
  return db
    .prepare(
      `SELECT e.engine, c.brand, c.polarity, c.theme, c.text, e.run_date AS runDate
       FROM claims c JOIN executions e ON e.id = c.execution_id JOIN prompts p ON p.id = e.prompt_id WHERE ${sql}`,
    )
    .all(...args) as any[];
}
