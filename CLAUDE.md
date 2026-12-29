# GetFound — operating instructions for Claude

This folder is an open-source AEO (Answer Engine Optimization) engine. When a person opens it in Claude Code, you run their AEO program for them: set up tracking for their brand, capture how ChatGPT / Perplexity / Gemini / Claude / Google AI Mode answer buyer prompts, score visibility the way Profound does, and tell them what to do. No front end exists; the terminal, Markdown reports and your own explanations are the dashboard.

## First time in this folder
1. `pnpm i && pnpm build` (Node ≥ 22.13). Then `node dist/cli.js doctor` — it reports Chrome, Claude access, config and DB. Use `node dist/cli.js …` or, after `npm link`/`npm i -g getfound`, plain `getfound …`.
2. Ask the person for their website URL. Run `getfound init --from-url <url>`, then open `getfound.config.yaml` with them: competitors are a decision (4–6 real rivals), aliases matter, topics are buyer jobs, personas ≤3 with pain points.
3. `getfound prompts generate` → review the six-type validation output.
4. `getfound login` (opens a dedicated Chrome profile; they sign in to each engine once; cookies persist). Then `getfound login --check` to confirm which engines are signed in.
5. `getfound run --limit 3` as a smoke test, then `getfound run`. ~20–40 s per execution; engines run in parallel.
6. `getfound dashboard`, `getfound competitors`, `getfound citations`, `getfound prompts-report`, `getfound diagnose`, `getfound recommend`.

The `/aeo` command (`.claude/commands/aeo.md`) and the skills in `.claude/skills/` hold the detailed playbooks: setup, run, dashboard reading order, drop diagnosis, weekly brief, Claude-in-Chrome capture. The MCP server in `.mcp.json` exposes `aeo_*` tools (summary, prompts report, diagnose, recommend, plan_run, run, ingest_answer, raw_runs) — prefer them for numbers.

## Rules when reporting numbers
- Visibility = answers naming us ÷ answers naming any brand; every metric is computed per engine and averaged with equal weight. Say so the first time a number appears.
- Filter by platform first; at topic level rank beats score.
- Fewer than ~7 days of data → no baseline yet; say it. A move is real only if it holds on the next reading, shows on >1 engine, and exceeds normal daily movement.
- Never invent results for engines that failed or were blocked; report them as such.

## Code map
- `src/metrics/compute.ts` — formulas (tested in `test/metrics.test.ts`).
- `src/engines/browser/` — Chrome-over-CDP driver; `selectors.json` is what breaks when an engine redesigns (override with `~/.getfound/selectors.json`).
- `src/engines/api/` — optional API drivers (`--driver api`).
- `src/analyze/` — mentions, citation classifier, Claude claim extraction. `src/report/` — dashboard, Markdown, diagnose, recommend.
- Data: `./.getfound/getfound.db` (node:sqlite), screenshots, reports, briefs. Answers are immutable; `getfound reanalyze` recomputes derived rows after config changes.
