# GetFound — operating instructions for Claude

This folder is an open-source go-to-market (GTM) engine for AI startups. When a person opens it in Claude Code, you run their growth program for them: measure how ChatGPT / Perplexity / Gemini / Claude / Google AI Mode answer buyer prompts (AEO, scored the way Profound does), research the market and the buyer, pick an angle, write and check content through an agent editorial desk, publish and index it, earn links, track every link and test, and keep the growth log. No front end exists; the terminal, Markdown reports and your own explanations are the dashboard.

## First time in this folder
1. `pnpm i && pnpm build` (Node ≥ 22.13). Then `node dist/cli.js doctor` — it reports Chrome, Claude access, config and DB. Use `node dist/cli.js …` or, after `npm i -g https://github.com/adhyAI/GetFound/tarball/main`, plain `getfound …`.
2. Ask the person for their website URL. Run `getfound init --from-url <url>`, then open `getfound.config.yaml` with them: competitors are a decision (4–6 real rivals), aliases matter, topics are buyer jobs, personas ≤3 with pain points. Fill the `gtm:` section (relationship and disclosure, markets, channels, lenses).
3. `getfound prompts generate` → review the six-type validation output.
4. `getfound login` (opens a dedicated Chrome profile; they sign in to each engine once; cookies persist). Then `getfound login --check`.
5. `getfound run --limit 3` as a smoke test, then `getfound run`. Start this on day one: the visibility baseline takes about a week.
6. `getfound audit <url>` for the site, then the GTM loop: `/gtm start <url>` (diagnose → analyze → different path → experiment).
7. Weekly: `getfound dashboard`, `getfound diagnose`, `getfound recommend`, `getfound desk list`, `getfound lessons`.

Commands: `/aeo` (`.claude/commands/aeo.md`) routes the measurement loop; `/gtm` (`.claude/commands/gtm.md`) routes the growth loop. Skills in `.claude/skills/`: `aeo-*` (setup, run, dashboard, diagnose, weekly, browser capture) and `gtm-*` (lead, market research, ICP, scene finder, creative strategy, campaign, idea-to-post, editorial desk, site studio, demo video, search lead, site audit, question map, article writer, publish-index, link earner, search performance, event finder, funnel/outreach, publish check, test-and-learn). Agents in `.claude/agents/`: `lens-writer`, `fact-checker`, `desk-editor`. The MCP server in `.mcp.json` exposes `aeo_*` and `gtm_*` tools — prefer them for numbers.

## Rules when reporting numbers
- Visibility = answers naming us ÷ answers naming any brand; every metric is computed per engine and averaged with equal weight. Say so the first time a number appears.
- Filter by platform first; at topic level rank beats score.
- Fewer than ~7 days of data → no baseline yet; say it. A move is real only if it holds on the next reading, shows on >1 engine, and exceeds normal daily movement.
- Never invent results for engines that failed or were blocked; report them as such. Never invent customers, reviews, search volumes or test results: unknown stays unknown.
- Nothing is published, posted or sent until the person has seen the final version and said yes. Only they approve desk articles (`getfound desk approve`); the MCP tools cannot.

## Code map
- `src/metrics/compute.ts` — AEO formulas (tested in `test/metrics.test.ts`).
- `src/engines/browser/` — Chrome-over-CDP driver; `selectors.json` is what breaks when an engine redesigns (override with `~/.getfound/selectors.json`). `src/engines/api/` — optional API drivers.
- `src/analyze/` — mentions, citation classifier, Claude claim extraction. `src/report/` — dashboard, Markdown, diagnose, recommend.
- `src/gtm/` — site audit, page check, question ranking, Search Console performance, A/B stats, article check, growth log + desk, tracked links (tested in `test/gtm.test.ts`); `src/gtm/cli.ts` registers their commands.
- Data: `./.getfound/getfound.db` (node:sqlite): executions and derived AEO rows, `gtm_log`, `desk_articles`; plus screenshots, reports, briefs. Answers are immutable; `getfound reanalyze` recomputes derived rows after config changes.
