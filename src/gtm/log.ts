/**
 * Growth log and editorial desk, stored in the project's SQLite file.
 * The log is the shared memory of every GTM skill: one row per product decision, published
 * piece, test, question, article, visibility reading, link ask, event or lesson.
 * The desk is the queue of articles waiting for the owner: writers never approve their own work.
 */
import type { DB } from "../db/db.js";

export const LOG_TABS = {
  products: ["product", "constraint", "customers", "deal", "next_step"],
  content: ["date", "piece", "channel", "tracking_code", "link", "views", "clicks", "signups", "note"],
  tests: ["bet", "version_a", "version_b", "n_a", "conv_a", "n_b", "conv_b", "verdict", "lesson"],
  questions: ["question", "buyer", "stage", "source", "demand", "fit", "proof", "win", "page", "format"],
  articles: ["url", "question", "published", "updated", "impressions", "clicks", "position", "signups"],
  visibility: ["date", "engine", "answers", "named", "cited", "note"],
  links: ["target", "contact", "asked", "result", "link_type", "visitors"],
  events: ["event", "date", "place", "cost", "score", "role", "result"],
  lessons: ["kind", "text", "audience", "channel", "evidence"],
} as const;
export type LogTab = keyof typeof LOG_TABS;
export const LESSON_KINDS = ["hint", "rule", "retired"] as const;

export interface LogRow {
  id: number;
  tab: LogTab;
  data: Record<string, unknown>;
  created_at: string;
}

export function isLogTab(t: string): t is LogTab {
  return t in LOG_TABS;
}

export function addLog(db: DB, tab: LogTab, data: Record<string, unknown>): number {
  if (!isLogTab(tab)) throw new Error(`Unknown tab "${tab}". Tabs: ${Object.keys(LOG_TABS).join(", ")}`);
  if (!data || typeof data !== "object" || Array.isArray(data)) throw new Error("data must be an object");
  if (tab === "lessons") {
    const kind = String(data.kind ?? "hint").toLowerCase();
    if (!(LESSON_KINDS as readonly string[]).includes(kind)) throw new Error(`lesson kind must be one of ${LESSON_KINDS.join(", ")}`);
    if (!data.text) throw new Error("a lesson needs text");
    data = { ...data, kind };
  }
  const r = db.prepare(`INSERT INTO gtm_log (tab, data) VALUES (?, ?)`).run(tab, JSON.stringify(data)) as { lastInsertRowid: number | bigint };
  return Number(r.lastInsertRowid);
}

export function listLog(db: DB, tab?: LogTab, opts: { since?: string; limit?: number; where?: Record<string, unknown> } = {}): LogRow[] {
  const cond: string[] = [];
  const args: (string | number)[] = [];
  if (tab) {
    cond.push("tab = ?");
    args.push(tab);
  }
  if (opts.since) {
    cond.push("created_at >= ?");
    args.push(opts.since);
  }
  const rows = db.prepare(`SELECT id, tab, data, created_at FROM gtm_log ${cond.length ? "WHERE " + cond.join(" AND ") : ""} ORDER BY id DESC LIMIT ?`).all(...args, opts.limit ?? 200) as any[];
  let out = rows.map((r) => ({ id: r.id, tab: r.tab as LogTab, data: JSON.parse(r.data), created_at: r.created_at }));
  if (opts.where) out = out.filter((r) => Object.entries(opts.where!).every(([k, v]) => String(r.data[k] ?? "").toLowerCase() === String(v).toLowerCase()));
  return out;
}

export function lessons(db: DB, kind?: string): LogRow[] {
  return listLog(db, "lessons", { limit: 500, where: kind ? { kind } : undefined });
}

export function renderLogRows(rows: LogRow[]): string {
  if (!rows.length) return "(no rows)";
  const cols = Array.from(new Set(rows.flatMap((r) => Object.keys(r.data))));
  const L = [`| id | when | ${cols.join(" | ")} |`, `| --- | --- | ${cols.map(() => "---").join(" | ")} |`];
  for (const r of rows) L.push(`| ${r.id} | ${r.created_at.slice(0, 10)} | ${cols.map((c) => String(r.data[c] ?? "").replace(/\|/g, "/").replace(/\n/g, " ")).join(" | ")} |`);
  return L.join("\n");
}

// ---------- editorial desk ----------
export const DESK_STATUSES = ["review", "approved", "changes", "dropped", "published"] as const;
export type DeskStatus = (typeof DESK_STATUSES)[number];

export interface DeskArticle {
  id: string;
  status: DeskStatus;
  title: string;
  reader: string;
  note: string;
  url: string;
  data: Record<string, unknown>;
  updated_at: string;
}

function slugify(s: string): string {
  return s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 60) || "article";
}

export function deskQueue(db: DB, article: Record<string, unknown>): string {
  const title = String(article.title ?? "");
  if (!title) throw new Error("an article needs a title");
  let id = String(article.id ?? slugify(title));
  const exists = (x: string) => !!db.prepare(`SELECT 1 FROM desk_articles WHERE id = ?`).get(x);
  if (!article.id) for (let n = 2; exists(id); n++) id = `${slugify(title)}-${n}`;
  else if (exists(id)) throw new Error(`article ${id} already exists; use deskUpdate`);
  const data = { ...article, id, status: "review" };
  db.prepare(`INSERT INTO desk_articles (id, status, title, reader, note, url, data) VALUES (?, 'review', ?, ?, '', '', ?)`).run(id, title, String(article.reader ?? ""), JSON.stringify(data));
  return id;
}

/** A writer's revision: replaces the text and returns the article to review (never to approved). */
export function deskUpdate(db: DB, id: string, article: Record<string, unknown>): void {
  const cur = deskGet(db, id);
  if (!cur) throw new Error(`no article ${id}`);
  const data: Record<string, unknown> = { ...cur.data, ...article, id, status: "review" };
  db.prepare(`UPDATE desk_articles SET status = 'review', title = ?, reader = ?, data = ?, updated_at = datetime('now') WHERE id = ?`).run(String(data.title ?? cur.title), String(data.reader ?? cur.reader), JSON.stringify(data), id);
}

export function deskGet(db: DB, id: string): DeskArticle | null {
  const r = db.prepare(`SELECT * FROM desk_articles WHERE id = ?`).get(id) as any;
  return r ? { ...r, data: JSON.parse(r.data) } : null;
}

export function deskList(db: DB, status?: DeskStatus): Omit<DeskArticle, "data">[] {
  const rows = (status ? db.prepare(`SELECT id, status, title, reader, note, url, updated_at FROM desk_articles WHERE status = ? ORDER BY updated_at DESC`).all(status) : db.prepare(`SELECT id, status, title, reader, note, url, updated_at FROM desk_articles ORDER BY updated_at DESC`).all()) as any[];
  return rows;
}

/**
 * Change an article's status. `approved` is the owner's decision alone: it is refused unless
 * `owner` is true, which only the CLI sets (a person at the keyboard), never the MCP tools.
 */
export function deskSetStatus(db: DB, id: string, status: DeskStatus, opts: { note?: string; url?: string; owner?: boolean } = {}): void {
  if (!(DESK_STATUSES as readonly string[]).includes(status)) throw new Error(`status must be one of ${DESK_STATUSES.join(", ")}`);
  const cur = deskGet(db, id);
  if (!cur) throw new Error(`no article ${id}`);
  if (status === "approved" && !opts.owner) throw new Error("Only the owner approves: run `getfound desk approve <id>` yourself.");
  if (status === "published" && cur.status !== "approved") throw new Error(`article ${id} is "${cur.status}", not approved. Nothing is published without the owner's approval.`);
  const data = { ...cur.data, status, note: opts.note ?? cur.note, url: opts.url ?? cur.url };
  db.prepare(`UPDATE desk_articles SET status = ?, note = ?, url = ?, data = ?, updated_at = datetime('now') WHERE id = ?`).run(status, opts.note ?? cur.note, opts.url ?? cur.url, JSON.stringify(data), id);
}

/** The owner's approval, from the CLI only. */
export function deskApprove(db: DB, id: string, note?: string): void {
  deskSetStatus(db, id, "approved", { note, owner: true });
}

export function renderDesk(rows: Omit<DeskArticle, "data">[]): string {
  if (!rows.length) return "The desk is empty.";
  const L = ["| id | status | title | reader | note | updated |", "| --- | --- | --- | --- | --- | --- |"];
  for (const r of rows) L.push(`| ${r.id} | ${r.status} | ${r.title} | ${r.reader} | ${(r.note || "").slice(0, 60)} | ${r.updated_at.slice(0, 16)} |`);
  const waiting = rows.filter((r) => r.status === "review").length;
  L.push("", waiting > 8 ? `${waiting} waiting for review: do not write more until the owner has read these.` : `${waiting} waiting for review.`);
  return L.join("\n");
}
