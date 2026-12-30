export const SCHEMA_SQL = `PRAGMA journal_mode = WAL;
PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS meta (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL
);

-- One row per applied migration (see db/db.ts MIGRATIONS). Migrations only add; downgrading code keeps data.
CREATE TABLE IF NOT EXISTS schema_version (
  version INTEGER PRIMARY KEY,
  applied_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS config_versions (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  yaml TEXT NOT NULL,
  note TEXT
);

-- Prompt text is what was actually sent; topic/type/intent/tags are read from here but
-- re-mapped from config at query time when the prompt still exists in the library.
CREATE TABLE IF NOT EXISTS prompts (
  id TEXT PRIMARY KEY,                 -- stable id, e.g. p_8f3a2c
  topic_id TEXT NOT NULL,
  text TEXT NOT NULL,
  type TEXT NOT NULL,                  -- discovery|competitor|validation|accuracy|sentiment|market_perception
  intent TEXT NOT NULL,                -- commercial|informational
  tags TEXT NOT NULL DEFAULT '[]',     -- JSON array
  active INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS executions (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  prompt_id TEXT NOT NULL REFERENCES prompts(id),
  engine TEXT NOT NULL,
  region TEXT NOT NULL DEFAULT 'US',
  persona_id TEXT NOT NULL DEFAULT '',  -- '' = no persona (baseline)
  run_date TEXT NOT NULL,               -- YYYY-MM-DD in America/New_York (Profound counts days in ET)
  driver TEXT NOT NULL,                 -- cdp|claude-in-chrome|api|manual
  model TEXT,                           -- model label if known
  status TEXT NOT NULL DEFAULT 'ok',    -- ok|empty|blocked|selector_miss|error (see engines/types.ts)
  answer_text TEXT NOT NULL DEFAULT '',
  answer_html TEXT,
  screenshot_path TEXT,
  fanouts TEXT NOT NULL DEFAULT '[]',   -- JSON array of search queries the engine exposed
  error TEXT,
  duration_ms INTEGER,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  truncated INTEGER NOT NULL DEFAULT 0,          -- 1 = answer still growing at timeout (excluded from visibility by default)
  analysis_status TEXT NOT NULL DEFAULT 'pending', -- pending|partial|full (Claude pass not run | failed | done)
  UNIQUE (prompt_id, engine, region, persona_id, run_date)
);
CREATE INDEX IF NOT EXISTS ix_exec_date ON executions(run_date);
CREATE INDEX IF NOT EXISTS ix_exec_prompt ON executions(prompt_id);

-- Derived tables below are recomputable from executions + config (getfound reanalyze).
CREATE TABLE IF NOT EXISTS mentions (
  execution_id INTEGER NOT NULL REFERENCES executions(id) ON DELETE CASCADE,
  brand TEXT NOT NULL,                  -- canonical brand name
  position INTEGER NOT NULL,            -- 1 = first brand mentioned
  tracked INTEGER NOT NULL DEFAULT 1,   -- 1 = in config; 0 = discovered (unmapped) brand
  PRIMARY KEY (execution_id, brand)
);

CREATE TABLE IF NOT EXISTS citations (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  execution_id INTEGER NOT NULL REFERENCES executions(id) ON DELETE CASCADE,
  url TEXT NOT NULL,
  domain TEXT NOT NULL,
  category TEXT NOT NULL,
  position INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS ix_cit_exec ON citations(execution_id);
CREATE INDEX IF NOT EXISTS ix_cit_domain ON citations(domain);

CREATE TABLE IF NOT EXISTS claims (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  execution_id INTEGER NOT NULL REFERENCES executions(id) ON DELETE CASCADE,
  brand TEXT NOT NULL,
  text TEXT NOT NULL,
  polarity TEXT NOT NULL,               -- positive|negative
  theme TEXT NOT NULL DEFAULT ''
);
CREATE INDEX IF NOT EXISTS ix_claims_exec ON claims(execution_id);

-- Brand names seen in answers that are not in config (Profound "Unmapped"/"Suggestions").
CREATE TABLE IF NOT EXISTS unmapped_brands (
  name TEXT PRIMARY KEY,
  seen INTEGER NOT NULL DEFAULT 1,
  last_seen TEXT NOT NULL DEFAULT (datetime('now'))
);

-- Growth log: the shared memory of the GTM skills. One row per decision, piece, test, question,
-- article, visibility reading, link ask, event or lesson. Rows are added, never overwritten.
CREATE TABLE IF NOT EXISTS gtm_log (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  tab TEXT NOT NULL,                    -- products|content|tests|questions|articles|visibility|links|events|lessons
  data TEXT NOT NULL,                   -- JSON object
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS ix_log_tab ON gtm_log(tab);

-- Gap finder: public evidence of pain (forum posts, issues, reviews, suggestions). Immutable; id = sha1(source|url|text).
CREATE TABLE IF NOT EXISTS gtm_evidence (
  id TEXT PRIMARY KEY,
  run_date TEXT NOT NULL,               -- ET day it was first collected
  source TEXT NOT NULL,                 -- hn|stackexchange|github|reddit|appstore|suggest|g2|capterra|trustpilot|producthunt
  url TEXT NOT NULL,
  author TEXT,
  posted_at TEXT,                       -- YYYY-MM-DD when the source gives one
  text TEXT NOT NULL,
  title TEXT,
  weight REAL,                          -- source-native: points, score, reactions, stars
  rival TEXT,                           -- competitor named in the item, if any
  seed TEXT NOT NULL                    -- search phrase that found it
);
CREATE INDEX IF NOT EXISTS ix_evidence_source ON gtm_evidence(source, run_date);

-- Editorial desk: articles waiting for the owner. Only the owner sets 'approved'.
CREATE TABLE IF NOT EXISTS desk_articles (
  id TEXT PRIMARY KEY,
  status TEXT NOT NULL DEFAULT 'review', -- review|approved|changes|dropped|published
  title TEXT NOT NULL DEFAULT '',
  reader TEXT NOT NULL DEFAULT '',
  note TEXT NOT NULL DEFAULT '',
  url TEXT NOT NULL DEFAULT '',
  data TEXT NOT NULL,                   -- full article JSON (see gtm-editorial-desk/references/article-format.md)
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);
`;
