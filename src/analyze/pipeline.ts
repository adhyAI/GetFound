import type { DB } from "../db/db.js";
import type { Config } from "../config/schema.js";
import { trackedBrands } from "../config/schema.js";
import { findMentions, mergePositions } from "./mentions.js";
import { classifyAll, isEngineOrJunkUrl } from "./citations.js";
import { extractWithLlm } from "./extract.js";

export interface AnalyzeOptions {
  /** Use Claude to find untracked brands and extract sentiment claims. Default true. */
  llm?: boolean;
}

/**
 * Turn a stored execution into mentions / citations / claims rows. Idempotent: wipes and
 * recomputes derived rows for the execution. Run again after config changes (`getfound reanalyze`).
 */
export async function analyzeExecution(db: DB, cfg: Config, executionId: number, opts: AnalyzeOptions = {}): Promise<void> {
  const ex = db.prepare(`SELECT e.*, p.type AS prompt_type FROM executions e JOIN prompts p ON p.id = e.prompt_id WHERE e.id = ?`).get(executionId) as any;
  if (!ex || ex.status !== "ok") return;
  const answer: string = ex.answer_text ?? "";

  db.prepare(`DELETE FROM mentions WHERE execution_id = ?`).run(executionId);
  db.prepare(`DELETE FROM citations WHERE execution_id = ?`).run(executionId);
  db.prepare(`DELETE FROM claims WHERE execution_id = ?`).run(executionId);

  let mentions = findMentions(answer, cfg);
  const trackedNames = new Set(trackedBrands(cfg).map((b) => b.name.toLowerCase()));
  const excluded = new Set(cfg.excludeBrands.map((b) => b.toLowerCase()));

  if (opts.llm !== false) {
    try {
      const wantClaims = ex.prompt_type === "sentiment" || ex.prompt_type === "competitor" || ex.prompt_type === "accuracy";
      const x = await extractWithLlm(answer, cfg, { wantClaims });
      const discovered = x.brands.filter((b) => !trackedNames.has(b.toLowerCase()) && !excluded.has(b.toLowerCase()));
      mentions = mergePositions(mentions, discovered, answer);
      const up = db.prepare(`INSERT INTO unmapped_brands (name, seen, last_seen) VALUES (?, 1, datetime('now')) ON CONFLICT(name) DO UPDATE SET seen = seen + 1, last_seen = datetime('now')`);
      for (const d of discovered) up.run(d);
      const ic = db.prepare(`INSERT INTO claims (execution_id, brand, text, polarity, theme) VALUES (?, ?, ?, ?, ?)`);
      for (const c of x.claims) if (trackedNames.has(c.brand.toLowerCase())) ic.run(executionId, canonical(c.brand, cfg), c.text, c.polarity, c.theme ?? "");
    } catch (err) {
      // LLM failure must never lose the execution; string matching stands.
      process.stderr.write(`  (llm extraction skipped for execution ${executionId}: ${(err as Error).message.split("\n")[0]})\n`);
    }
  }

  const im = db.prepare(`INSERT OR REPLACE INTO mentions (execution_id, brand, position, tracked) VALUES (?, ?, ?, ?)`);
  for (const m of mentions) im.run(executionId, m.brand, m.position, trackedNames.has(m.brand.toLowerCase()) ? 1 : 0);

  const urls: string[] = safeJson(ex.answer_html ? extractUrls(ex.answer_html) : [], []);
  const cits = classifyAll(urls.filter((u) => !isEngineOrJunkUrl(u)), cfg);
  const icit = db.prepare(`INSERT INTO citations (execution_id, url, domain, category, position) VALUES (?, ?, ?, ?, ?)`);
  for (const c of cits) icit.run(executionId, c.url, c.domain, c.category, c.position);
}

function canonical(name: string, cfg: Config): string {
  const b = trackedBrands(cfg).find((b) => b.name.toLowerCase() === name.toLowerCase() || b.aliases.some((a) => a.toLowerCase() === name.toLowerCase()));
  return b?.name ?? name;
}

function safeJson<T>(v: T, fallback: T): T {
  return v ?? fallback;
}

/** Engines store citation URLs in answer_html as a JSON array (drivers put them there) or raw HTML. */
export function extractUrls(html: string): string[] {
  const t = html.trim();
  if (t.startsWith("[")) {
    try {
      return (JSON.parse(t) as string[]).filter((u) => typeof u === "string");
    } catch {
      /* fall through */
    }
  }
  const out: string[] = [];
  const re = /https?:\/\/[^\s"'<>)\]]+/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(t))) out.push(m[0].replace(/[.,;:]+$/, ""));
  return out;
}

export async function reanalyzeAll(db: DB, cfg: Config, opts: AnalyzeOptions & { since?: string; onProgress?: (i: number, n: number) => void } = {}): Promise<number> {
  const rows = db.prepare(`SELECT id FROM executions WHERE status = 'ok' ${opts.since ? "AND run_date >= ?" : ""} ORDER BY id`).all(...(opts.since ? [opts.since] : [])) as { id: number }[];
  let i = 0;
  for (const r of rows) {
    await analyzeExecution(db, cfg, r.id, opts);
    opts.onProgress?.(++i, rows.length);
  }
  return rows.length;
}
