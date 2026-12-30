# TODOS

Deferred work with enough context to pick up later. Added by the v0.3 plan review on 2026-12-29. Items are sorted P0 first within each section.

## Reports

### Single-file HTML report with error bars

**What:** `getfound export --format html` renders the dashboard, confidence intervals as error bars, the competitor table and citations into one self-contained HTML file.

**Why:** Cofounders and investors do not read Markdown in a terminal; a forwardable page is what people share.

**Context:** Deferred from v0.3 (expansion E5). The weekly Markdown page covers sharing for now. `src/report/fmt.ts` (v0.3) and `getfound weekly` supply every number; start from `src/report/markdown.ts` and render the same rows with inline CSS, no external assets. This is UI scope: run a design review before shipping.

**Effort:** M
**Priority:** P2
**Depends on:** v0.3 PR 2 (intervals)

## Workspace

### Multi-product workspaces

**What:** One install, N product configs and databases, a `--project` switch on every command, and a cross-product summary.

**Why:** Agencies and multi-product founders run several products on one machine.

**Context:** Deferred by premise 4 of the v0.3 design (buyer is the single-product builder). Interim answer: one folder per product; `GETFOUND_ROOT` already points the MCP server at a folder. A real implementation touches config loading, the DB path, every CLI command and the MCP server root; design the project registry first.

**Effort:** L
**Priority:** P3
**Depends on:** None

## Measurement

### Control prompts as a category baseline (experiment)

**What:** A seventh prompt type `control`: category questions containing no brand or alias, excluded from visibility by default, reported as one row (share of control answers naming any configured brand, per engine).

**Why:** Separates category-wide shifts from brand-specific ones.

**Context:** Designed and then dropped from v0.3 after the outside-voice review: two control prompts per topic add roughly 40 browser jobs a day for a row that reads near zero for most small products, and per-prompt day-over-day variance (shipping in v0.3 PR 2) already supplies the noise model. Revisit after a month of real variance data. Touch points if built: `schema.ts` PROMPT_TYPES, `validate.ts`, `generate.ts` (separate generation call per topic), `store.ts`, `pipeline.ts`, `query.ts` `where()`, `summary.ts`.

**Effort:** M
**Priority:** P3
**Depends on:** v0.3 PR 2

### AI crawler traffic from access logs (`getfound logs`)

**What:** Parse nginx, Cloudflare and Vercel access logs for AI crawler hits (GPTBot, PerplexityBot, ClaudeBot, Google-Extended and the rest), verify with reverse DNS, and print a per-bot, per-page table.

**Why:** Explains zero citations: if an engine never fetches a page it cannot cite it. Profound calls this Agent Analytics.

**Context:** `src/gtm/page-check.ts` already carries the AI bot list. Log formats vary; parse the common combined format first and accept a `--format` flag. Reverse DNS is slow; cache per IP and cap concurrency.

**Effort:** M
**Priority:** P2
**Depends on:** None

### FactCheck accuracy score

**What:** Accuracy = accurate ÷ (accurate + inaccurate) claims, judged against a small knowledge base kept in `getfound.config.yaml`.

**Why:** Profound parity; tells the builder which engine states wrong prices or features.

**Context:** Claim extraction exists in `src/analyze/`. Needs a maintained fact list with an owner; without one the score decays silently. Attach to `accuracy` prompts only.

**Effort:** L
**Priority:** P3
**Depends on:** v0.3 PR 1 (canary) so new analysis runs on verified capture

### More engines: Copilot, Grok, DeepSeek

**What:** Browser drivers and `selectors.json` entries for three more answer engines.

**Why:** Broader coverage for builders whose buyers use them.

**Context:** Each engine is another selector set to keep alive. Add only with a canary entry and a smoke-matrix row, following the v0.3 pattern.

**Effort:** L
**Priority:** P3
**Depends on:** v0.3 PR 1 (canary)

## Observability

### Webhook alerts (`getfound alert`)

**What:** Post to a Slack or generic webhook when `diagnose` finds a real move or when `.getfound/logs/runs.jsonl` shows an engine with zero ok runs for two days.

**Why:** The builder should not have to look to learn that measurement broke or that a move happened.

**Context:** Builds directly on the v0.3 run log and z-test. Webhook URL is a secret: read from env or `~/.getfound/secrets`, never from the project config, and never log it.

**Effort:** S
**Priority:** P2
**Depends on:** v0.3 PR 2, PR 3

## Search

### Search Console API connector

**What:** `getfound performance --live` pulls the last 28 days from the Search Console API instead of a CSV export.

**Why:** Removes the one manual export from the weekly habit.

**Context:** `src/gtm/performance.ts` already parses the CSV shape; the API returns the same columns. Needs a Google OAuth flow and token storage under `~/.getfound/`.

**Effort:** M
**Priority:** P3
**Depends on:** None

## Completed
