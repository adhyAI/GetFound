# Contributing to GetFound

The most valuable contribution is **keeping the engine selectors working**. Answer engines redesign their UIs often.

## Fixing a broken engine
1. Confirm it: `getfound doctor --engines <engine>` asks the engine one public question and judges input found / answer read / sources cited. Nothing is stored. Add `--public` to run signed out and tell a login wall from a selector problem. `GETFOUND_DEBUG=1 getfound doctor --engines <engine>` writes every step to `.getfound/logs/debug-<date>.log`.
2. Read the status. `blocked` is a login wall or captcha (sign in with `getfound login`); `selector_miss` means the UI changed; `empty` means the container was found but held no text; `error` carries the exception message.
3. Inspect the live page in the GetFound Chrome profile (`~/.getfound/chrome-profile`): find the prompt input, the answer container, the stop/streaming indicator, citation links and visible search queries.
4. Edit `src/engines/browser/selectors.json` (or test first with `~/.getfound/selectors.json`, which is deep-merged over it per engine and field without rebuilding; `doctor` marks engines with an override). Lists are tried in order; put the most specific selector first and keep a generic fallback last.
5. Run `pnpm build && getfound doctor --engines <engine>`, then `getfound run --engines <engine> --limit 2 --force` and check `getfound export --format json` shows the full answer text and citations.
6. Open a PR with the engine, the date, the doctor matrix and a screenshot.

## Adding an engine
Add it to `ENGINE_IDS` (`src/config/schema.ts`), `ENGINES` (`src/engines/types.ts`), a selector set, `MUST_CITE` in `src/engines/doctor.ts` if the engine always cites, and the junk-host list in `src/analyze/citations.ts` so the engine's own domain never counts as a citation.

## Metrics and statistics
Formulas live in `src/metrics/compute.ts` (tested in `test/metrics.test.ts`) and the intervals, minimum detectable effect and paired test in `src/metrics/stats.ts` (tested in `test/stats.test.ts` against seeded fixtures; the bootstrap is seeded so the numbers are pinned). Both follow `docs/statistics.md`. Changes to a formula need a test, a `docs/statistics.md` update and a README update.

## Database
Schema changes go through `MIGRATIONS` in `src/db/db.ts` (additive `ALTER TABLE … ADD COLUMN`, guarded by `PRAGMA table_info`, versioned in `schema_version`). `test/run.test.ts` opens a v0.2-shaped database and checks the migration.

## Dev
```
pnpm i
pnpm test            # pure, no network
pnpm build
node dist/cli.js doctor --engines
pnpm test:live       # drives the real engines through the signed-in profile; needs getfound.config.yaml and `getfound login`
```
Releases follow `docs/release.md`.
