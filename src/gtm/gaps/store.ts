/** Evidence store: insert-or-ignore by id, so re-runs grow the corpus and nothing is counted twice. */
import type { DB } from "../../db/db.js";
import type { Evidence, SourceId } from "./types.js";

export function storeEvidence(db: DB, runDate: string, items: Evidence[]): { added: number; existing: number } {
  const ins = db.prepare(`INSERT OR IGNORE INTO gtm_evidence (id, run_date, source, url, author, posted_at, text, title, weight, rival, seed) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`);
  let added = 0,
    existing = 0;
  for (const e of items) {
    const r = ins.run(e.id, runDate, e.source, e.url, e.author ?? null, e.date ?? null, e.text, e.title ?? null, e.weight ?? null, e.rival ?? null, e.seed);
    if (Number(r.changes) > 0) added++;
    else existing++;
  }
  return { added, existing };
}

interface Row {
  id: string;
  run_date: string;
  source: string;
  url: string;
  author: string | null;
  posted_at: string | null;
  text: string;
  title: string | null;
  weight: number | null;
  rival: string | null;
  seed: string;
}

export function listEvidence(db: DB, opts: { source?: SourceId; sinceRun?: string; limit?: number } = {}): (Evidence & { runDate: string })[] {
  const where: string[] = [];
  const args: (string | number)[] = [];
  if (opts.source) {
    where.push("source = ?");
    args.push(opts.source);
  }
  if (opts.sinceRun) {
    where.push("run_date >= ?");
    args.push(opts.sinceRun);
  }
  const rows = db.prepare(`SELECT * FROM gtm_evidence ${where.length ? "WHERE " + where.join(" AND ") : ""} ORDER BY run_date DESC, rowid DESC LIMIT ?`).all(...args, opts.limit ?? 5000) as unknown as Row[];
  return rows.map((r) => ({ id: r.id, runDate: r.run_date, source: r.source as SourceId, url: r.url, author: r.author ?? undefined, date: r.posted_at ?? undefined, text: r.text, title: r.title ?? undefined, weight: r.weight ?? undefined, rival: r.rival ?? undefined, seed: r.seed }));
}

export function evidenceCounts(db: DB): { total: number; bySource: Record<string, number>; runs: number } {
  const rows = db.prepare(`SELECT source, COUNT(*) AS n FROM gtm_evidence GROUP BY source`).all() as { source: string; n: number }[];
  const runs = (db.prepare(`SELECT COUNT(DISTINCT run_date) AS n FROM gtm_evidence`).get() as { n: number }).n;
  return { total: rows.reduce((a, r) => a + r.n, 0), bySource: Object.fromEntries(rows.map((r) => [r.source, r.n])), runs };
}
