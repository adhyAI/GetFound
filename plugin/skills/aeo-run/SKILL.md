---
name: aeo-run
description: Execute the daily AEO cycle with GetFound — every prompt × engine × region × persona through the user's own Chrome (front-end capture) or APIs. Use when the user says "run the prompts", "collect today's data", "refresh visibility", or asks to schedule daily runs.
---

# AEO run (collect executions)

An **execution** = one prompt on one engine, for one region and one persona, on one Eastern-Time day. Each prompt runs once per day per engine; variability is handled by aggregating across prompts and days, not by repeat sampling.

## Steps

1. Preview the matrix: `getfound run --plan`. Report counts per engine and estimated time (~30 s per execution via browser; engines run one at a time unless `browser.parallelEngines: true`). If it warns about `browser.maxDailyMinutes`, suggest `--no-personas`, fewer topics or fewer engines.
2. First time, prove capture works: `getfound doctor --engines` asks one neutral prompt per engine (nothing stored) and prints input / answer / citations per engine. Then a smoke test: `getfound run --limit 3 --no-personas`. Statuses: `ok`; `empty` (engine answered nothing, not a failure); `blocked` (login/captcha wall → `getfound login`, then `getfound login --check`); `selector_miss` (page loaded without a wall but our selectors matched nothing → engine redesign; edit `~/.getfound/selectors.json`, see README "Fixing selectors", and open an issue); `error` (exception; rerun with `--debug` and read `.getfound/logs/debug-<date>.log`). `run` exits 2 when any blocked/selector_miss/error row was written; an ok row is never overwritten by a failed retry.
3. Full run: `getfound run` (default driver `cdp` = user's Chrome, dedicated GetFound profile). Tell the user not to touch that Chrome window. Re-running the same day is a no-op for finished rows (resumable).
4. API alternative when keys exist (`OPENAI_API_KEY`, `PERPLEXITY_API_KEY`, `GEMINI_API_KEY`, `ANTHROPIC_API_KEY`): `getfound run --driver api`. Say plainly that API answers are not identical to what users see in the front end.
5. If the user has the Claude in Chrome extension and prefers you to drive the engines, use the `aeo-browser-capture` skill instead.
6. Schedule: `getfound schedule` prints the entry; `getfound schedule --install` writes it (Task Scheduler / launchd / cron). It runs `getfound daily` = `run` then `doctor --engines`, logged to `.getfound/logs/run-<date>.log`. The machine must be awake and the GetFound Chrome profile closed at that hour. `getfound doctor` flags the last 7 runs (selector misses, zero ok, blocked).
7. After the run: `getfound dashboard --since 1d` for today's snapshot; remind that ~7 days are needed for a baseline.

## Reporting
Summarise per engine: ok / empty / blocked / selector_miss / error, truncated answers, how many citations were captured, and anything that needs the user (login, captcha, stale selectors). Never fabricate results for engines that failed, and never read a failed engine as low visibility.
