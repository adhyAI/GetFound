---
name: aeo-dashboard
description: Read and explain AEO metrics from GetFound — visibility score, rank, share of voice, average position, citation share, sentiment, by topic/engine/competitor. Use when the user asks "how visible are we in AI", "what's my AEO score", "who's winning", "where do citations come from".
---

# AEO dashboard (SAGE: Analyze)

Data source: MCP tool `aeo_summary` (JSON) or `getfound dashboard [--since 7d|30d] [--topic id] [--engine chatgpt] [--intent commercial] [--persona ''] [--tag x] [--include-truncated]`. Markdown report: `getfound dashboard --md`. The weekly page: `getfound weekly` (MCP `aeo_weekly`).

## Uncertainty (say it with every number)
- Visibility comes as `46% (32–68%, 6 prompts)`: the estimate, a 95% interval from a bootstrap over days, and the prompt count. Quote the whole thing; the prompt is the statistical unit.
- The **minimum detectable effect** (`mdeText`) is the smallest week-over-week move the data could tell from noise. A delta smaller than it is not a result.
- `baselineNote` says "no baseline yet" under 7 days, "too few prompts" under 5, or "1 engine". Read it verbatim before any number.
- `analysisNote` says how many answers await Claude analysis or were truncated; those rows are excluded or incomplete, so say so.
- Capture failures are statuses, not zeros: `blocked` (run `getfound login`), `selector_miss` (run `getfound doctor --engines`), `error`. An engine with no `ok` rows has no number; never report one.

## Definitions (Profound's public method; quote them when a number first appears)
- **Visibility score** = answers that mention us ÷ answers that mention *any* brand. Answers naming no brand are excluded. Computed **per engine, then averaged with equal weight** — never pooled.
- **Visibility rank** = our position among tracked brands by visibility. **At topic level, rank is the primary signal**, not the raw score.
- **Share of voice** = our mentions ÷ all brand mentions (each brand once per answer).
- **Average position** = where we appear among brands; 1 = first. Lower is better.
- **Citation share** = citations of our domains ÷ all citations. **Cited in** = % of answers with at least one owned citation.
- **Sentiment** = claims about us scored positive or negative (sums to 100%); themes show what the claims are about.

## How to read it (order matters)
1. **Filter by platform first.** Engines differ; a blended number hides platform-specific problems.
2. Headline + delta vs prior period. Ignore moves smaller than the minimum detectable effect; a move is real when it holds on the next reading, shows on >1 engine, and exceeds normal noise (`getfound diagnose` runs that test). Fewer than 7 days = no baseline yet.
3. Topics: sort by rank. Where rank is low but the leader's visibility is high, that is a winnable gap.
4. Competitors: who appears where we are absent (`getfound competitors`). Unmapped brands → add as competitor or exclude; otherwise the share is wrong.
5. Citations (`getfound citations`): source mix (owned/competition/social/earned_media/earned_institutions/pr_wire/other) and the competitor pages AI keeps citing.
   - High visibility, low citation share → other people's pages tell our story (earn/own those pages).
   - Low visibility, high citation share → our pages are read but our name is not in the answer (fix on-page: name the brand next to the liftable answer).
6. Prompts (`getfound prompts-report`): lowest-visibility prompts and the brands named instead — these become the week's briefs.

## Output
Lead with 3 numbers and what changed, then the single most important gap, then the command/skill for the next step (`/aeo diagnose` if something dropped, `/aeo weekly` for actions). Always say which period and filters you used.
