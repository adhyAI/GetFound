---
name: aeo-run
description: Execute the daily AEO cycle with GetFound — every prompt × engine × region × persona through the user's own Chrome (front-end capture) or APIs. Use when the user says "run the prompts", "collect today's data", "refresh visibility", or asks to schedule daily runs.
---

# AEO run (collect executions)

An **execution** = one prompt on one engine, for one region and one persona, on one Eastern-Time day. Each prompt runs once per day per engine; variability is handled by aggregating across prompts and days, not by repeat sampling.

## Steps

1. Preview the matrix: `getfound run --plan`. Report counts per engine and estimated time (~20–40 s per execution via browser, engines run in parallel).
2. First time, smoke test: `getfound run --limit 3 --engines chatgpt,perplexity`. If an engine reports `blocked`/login, run `getfound login` and retry. If `prompt input not found`, selectors are stale: check `~/.getfound/selectors.json` override (see README "Fixing selectors") and open an issue.
3. Full run: `getfound run` (default driver `cdp` = user's Chrome, dedicated GetFound profile). Tell the user not to touch that Chrome window. Re-running the same day is a no-op for finished rows (resumable).
4. API alternative when keys exist (`OPENAI_API_KEY`, `PERPLEXITY_API_KEY`, `GEMINI_API_KEY`, `ANTHROPIC_API_KEY`): `getfound run --driver api`. Say plainly that API answers are not identical to what users see in the front end.
5. If the user has the Claude in Chrome extension and prefers you to drive the engines, use the `aeo-browser-capture` skill instead.
6. Schedule: `getfound schedule` prints a Task Scheduler / cron line. Daily at a quiet hour, machine awake.
7. After the run: `getfound dashboard --since 1d` for today's snapshot; remind that ~7 days are needed for a baseline.

## Reporting
Summarise ok/failed/blocked per engine, how many citations were captured, and anything that needs the user (login, captcha). Never fabricate results for engines that failed.
