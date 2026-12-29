import type { DB } from "../db/db.js";
import type { Intent, PromptType } from "../config/schema.js";
import { promptId, type PromptDraft } from "./validate.js";

export interface PromptRow {
  id: string;
  topic_id: string;
  text: string;
  type: PromptType;
  intent: Intent;
  tags: string[];
  active: boolean;
}

export function upsertPrompts(db: DB, drafts: PromptDraft[]): { added: number; existing: number } {
  const ins = db.prepare(
    `INSERT INTO prompts (id, topic_id, text, type, intent, tags) VALUES (?, ?, ?, ?, ?, ?)
     ON CONFLICT(id) DO UPDATE SET type = excluded.type, intent = excluded.intent, tags = excluded.tags, active = 1`,
  );
  const exists = db.prepare(`SELECT 1 FROM prompts WHERE id = ?`);
  let added = 0,
    existing = 0;
  for (const d of drafts) {
    const id = promptId(d.text, d.topicId);
    if (exists.get(id)) existing++;
    else added++;
    ins.run(id, d.topicId, d.text, d.type, d.intent, JSON.stringify(d.tags ?? []));
  }
  return { added, existing };
}

export function listPrompts(db: DB, filter: { topicId?: string; tag?: string; type?: string; activeOnly?: boolean } = {}): PromptRow[] {
  const rows = db.prepare(`SELECT * FROM prompts ORDER BY topic_id, type, created_at`).all() as any[];
  return rows
    .map((r) => ({ ...r, tags: JSON.parse(r.tags), active: !!r.active }) as PromptRow)
    .filter((r) => (filter.activeOnly ?? true ? r.active : true))
    .filter((r) => !filter.topicId || r.topic_id === filter.topicId)
    .filter((r) => !filter.type || r.type === filter.type)
    .filter((r) => !filter.tag || r.tags.includes(filter.tag));
}

export function setPromptActive(db: DB, id: string, active: boolean): void {
  db.prepare(`UPDATE prompts SET active = ? WHERE id = ?`).run(active ? 1 : 0, id);
}

/** CSV with header: topic,prompt,type,tags  (tags separated by ;) */
export function parsePromptsCsv(csv: string, defaultType: PromptType = "discovery"): PromptDraft[] {
  const lines = csv.split(/\r?\n/).filter((l) => l.trim());
  if (!lines.length) return [];
  const header = splitCsv(lines[0]).map((h) => h.trim().toLowerCase());
  const ix = (n: string) => header.indexOf(n);
  const out: PromptDraft[] = [];
  for (const line of lines.slice(1)) {
    const c = splitCsv(line);
    const text = c[ix("prompt")] ?? c[1];
    const topicId = c[ix("topic")] ?? c[0];
    if (!text || !topicId) continue;
    const type = ((c[ix("type")] || defaultType) as PromptType).trim() as PromptType;
    const tags = (c[ix("tags")] || "").split(";").map((t) => t.trim()).filter(Boolean);
    const intentTag = tags.find((t) => t.startsWith("intent:"));
    const intent = (intentTag?.split(":")[1] as Intent) || (["discovery", "competitor", "validation"].includes(type) ? "commercial" : "informational");
    out.push({ text: text.trim(), topicId: topicId.trim(), type, intent, tags: [...new Set([`intent:${intent}`, `type:${type}`, ...tags])] });
  }
  return out;
}

function splitCsv(line: string): string[] {
  const out: string[] = [];
  let cur = "",
    q = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      if (q && line[i + 1] === '"') {
        cur += '"';
        i++;
      } else q = !q;
    } else if (ch === "," && !q) {
      out.push(cur);
      cur = "";
    } else cur += ch;
  }
  out.push(cur);
  return out;
}
