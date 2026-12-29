# Contributing to GetFound

The most valuable contribution is **keeping the engine selectors working**. Answer engines redesign their UIs often.

## Fixing a broken engine
1. Reproduce: `getfound run --engines <engine> --limit 1 --force`. The error names the step (input not found, no answer captured, login required).
2. Inspect the live page in the GetFound Chrome profile (`~/.getfound/chrome-profile`): find the prompt input, the answer container, the stop/streaming indicator, citation links and visible search queries.
3. Edit `src/engines/browser/selectors.json` (or test first with `~/.getfound/selectors.json`, which overrides it without rebuilding). Lists are tried in order; put the most specific selector first and keep a generic fallback last.
4. Run `pnpm build && getfound run --engines <engine> --limit 2 --force` and check `getfound export --format json` shows the full answer text and citations.
5. Open a PR with the engine, the date, and a screenshot.

## Adding an engine
Add it to `ENGINE_IDS` (`src/config/schema.ts`), `ENGINES` (`src/engines/types.ts`), a selector set, and the junk-host list in `src/analyze/citations.ts` so the engine's own domain never counts as a citation.

## Metrics
Formulas live in `src/metrics/compute.ts` and are tested in `test/metrics.test.ts` against the public definitions (per engine, then equal-weight average). Changes to a formula need a test and a README update.

## Dev
```
pnpm i
pnpm test
pnpm build
node dist/cli.js doctor
```
