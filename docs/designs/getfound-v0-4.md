# GetFound v0.4: the gap finder (`getfound gaps`)

## Context

Today GetFound asks the builder to pick an ideal customer, then the `gtm-market-research` and `gtm-icp` skills send Claude to read reviews and forums by hand. Picking the customer is the hardest step for someone who has just shipped a product, and the public web already holds the evidence: complaints, "is there a tool that…" threads, one-star reviews of rivals, GitHub issues nobody closes, app-store reviews, autocomplete. The user wants an agentic capability that **starts from that public evidence, clusters it into problems, and matches the problems to what the product can do**, so the output is "here is the gap you can start with, in buyers' words, with proof", not "tell me your ICP".

Decisions taken with the user (2026-12-30): sources = keyless public APIs **plus** review sites read through the GetFound Chrome profile; output = a ranked gap report that then feeds `personas:`, `topics:` and discovery prompts; matching = **code collects, de-duplicates and scores; Claude names clusters and judges fit**. Same rules as everything else: never invent evidence, every quote linked, unknown stays unknown, nothing written to config without the person's yes.

## What the user sees

```
getfound gaps https://lotosai.pro            # product teardown from the site, evidence pull, clusters, ranked gaps, report
getfound gaps https://lotosai.pro --apply    # after reading: write personas/topics/prompts from the chosen gap (asks per item)
/gtm gaps <url>                              # the skill: runs the command, reads the report, proposes the start-with gap
```

Report (`.getfound/reports/gaps-<date>.md`, also printed):

```
# Where to start — LotosAI                         evidence: 412 items, 9 sources, 2026-12-30

| # | Problem (buyers' words)                         | Who has it              | Evidence | Spread | Recency | Rival named | Fit | Score |
| 1 | "we spend hours re-writing the same proposal"   | freelance designers     | 63       | 5 src  | 71% <90d| 4× Notion   | 4   | 0.81 |
...
## 1. "we spend hours re-writing the same proposal"
Evidence (12 of 63): • "…" — r/freelance, 2026-11-02 [link] • "…" — G2 review of X, 2026-09 [link] …
Rivals blamed: Notion (4), Google Docs (3). Fit: product does A and B (pricing page, help centre), does not do C → 4/5.
Not found: any mention from agencies > 20 people. Cheapest test: one post in r/freelance; five conversations.
```

Scoring is printed with its parts so the person can disagree with one part.

## Architecture (new module `src/gtm/gaps/`)

```
 url ─▶ product teardown ─▶ seeds (category words, jobs, rivals) ─▶ collectors (HTTP + Chrome)
            │ fetchSiteText + Claude (ProductCardSchema)             │ each returns Evidence[] with status
            ▼                                                        ▼
       ProductCard                                       evidence store (SQLite `gtm_evidence`, dedup by url+text hash)
                                                                     ▼
                                     Claude: cluster → ProblemCluster[] (zod-validated, quotes must exist in evidence)
                                                                     ▼
                                     code: score per cluster = evidence × spread × recency × rival-blame × fit
                                                                     ▼
                                 Markdown report + JSON ─▶ --apply: personas / topics / prompts (per-item confirm)
```

### Files

- `src/gtm/gaps/types.ts` — `Evidence {id, source, url, author?, date?, text, title?, score?, rival?, seed}`, `ProductCard {name, oneLiner, jobs[], features[], limits[], pricing, payer, rivalsNamed[]}`, `ProblemCluster {id, label, quoteIds[], who, rivalsBlamed{}, fit{score,why}}`, `GapScore {evidence, spread, recency, rivalBlame, fit, total}`, `CollectorStatus = ok | empty | blocked | error` (same vocabulary as engine statuses).
- `src/gtm/gaps/product.ts` — `productCard(url, {fetcher, ask})`: reuse `fetchSiteText` (`src/init.ts`) extended to help-centre and docs paths; Claude with `askClaudeJson` + zod `ProductCardSchema`; the `<answer-data>` fence from `src/analyze/extract.ts` around page text (injection guard, same as v0.3).
- `src/gtm/gaps/seeds.ts` — `seedsFrom(card, cfg?)`: category phrases, job phrases ("how do I …", "is there a tool that …", "alternative to <rival>", "<rival> is terrible/slow/expensive"), rival names from the card plus `cfg.competitors`. Pure, tested.
- `src/gtm/gaps/collectors/` — one file per source, same signature `collect(seeds, opts): Promise<{status, items: Evidence[], note?}>`, each with a `fetcher` injected for tests:
  - `hn.ts` Algolia HN search API (keyless): Ask HN / comments matching seeds.
  - `stackexchange.ts` Stack Exchange API (keyless quota): questions with the seed phrases, votes as weight.
  - `github.ts` GitHub search issues API (unauthenticated 10 req/min; `GITHUB_TOKEN` optional): open issues on rival repos and seed phrases.
  - `reddit.ts` Reddit `.json` listings with a browser UA; if 403/429 → status `blocked` and fall back to the Chrome reader.
  - `appstore.ts` Apple App Store customer-review RSS (keyless) for rivals that have an app id; Google Play has no keyless feed → recorded as not available.
  - `suggest.ts` Google suggestions (already the endpoint named in `gtm-question-map`) for "<seed> problem / not working / alternative / vs".
  - `review-sites.ts` **Chrome path**: G2, Capterra, Trustpilot, Product Hunt pages for each rival, opened in the GetFound profile through `openChrome` (`src/engines/browser/cdp.ts`) and the `renderedFetcher` pattern in `src/gtm/render.ts`; one tab, serial, human pace, 1–3-star reviews first; selectors in a `review-selectors.json` with the same override file mechanism as the engines (`mergeSelectors` in `src/engines/browser/driver.ts`). Login wall or captcha → `blocked`, never a fake empty.
- `src/gtm/gaps/store.ts` — new table `gtm_evidence` (migration 3 in `src/db/db.ts` `MIGRATIONS`): `id, run_date, source, url, author, posted_at, text, title, rival, seed, hash UNIQUE`. Insert-or-ignore so re-runs grow the corpus and a later "new this week" is possible without building it now.
- `src/gtm/gaps/cluster.ts` — `clusterEvidence(items, card, ask)`: batches of ≤80 items to Claude inside the fence; `ClusterSchema` (zod) requires every `quoteIds` entry to exist in the batch (hallucinated quotes rejected, same discipline as `ExtractionSchema`); a second pass merges clusters across batches by label similarity (code, Jaccard on tokens, then Claude confirms merges). Fit per cluster judged by Claude **only from the ProductCard**, with the card sentence it relies on.
- `src/gtm/gaps/score.ts` — pure, tested:
  - evidence = log-scaled count (`1 - 1/(1+n/10)`),
  - spread = distinct sources ÷ sources that returned `ok` (not ÷ all configured, so a blocked source cannot punish),
  - recency = share of dated items within 90 days (undated excluded, shown as "n undated"),
  - rivalBlame = share of items naming a configured or card rival,
  - fit = Claude's 1–5 ÷ 5,
  - total = weighted mean (0.3 evidence, 0.2 spread, 0.15 recency, 0.1 rivalBlame, 0.25 fit); every part printed. A cluster with fewer than 5 items is listed under "thin evidence", never ranked.
- `src/gtm/gaps/report.ts` — `renderGaps(result)` Markdown and `writeGaps` → `.getfound/reports/gaps-<date>.md` + `.json`; a "Sources" table with each collector's status and count (blocked/error shown as such, as the engine matrix does); a "Not found" line per gap (the evidence that would have changed the score).
- `src/gtm/gaps/apply.ts` — `applyGap(cfg, gap, choices)`: proposes ≤3 personas in the first person from the cluster's "who" and quotes, 1–2 topics, and 5–10 discovery/competitor prompts via `upsertPrompts` (`src/prompts/store.ts`); writes config through the existing `config_versions` snapshot path; CLI asks per item (personas / topics / prompts) and `--yes` skips. Never applies without a tty confirmation or `--yes`.
- `src/gtm/cli.ts` — `gaps <url> [--sources a,b] [--no-chrome] [--max <n>] [--apply] [--yes] [--json]`; exit 2 if every collector failed (no evidence is not a result); job budget line like `run --plan` (Chrome pages × ~15 s).
- `src/mcp-server.ts` — `gtm_gaps` (runs collectors + clusters, returns the report; **cannot apply**, same rule as desk approval) and `gtm_gaps_read` (last report). `README` tool count 27 → 29.
- `src/start.ts` — optional step after the audit: `gaps` with `--no-chrome` and a small `--max` so the first hour ends with "the gap to start with" instead of a hand-picked persona; off by default behind `--gaps`, until the live check below passes.
- Skills (both `.claude/` and `plugin/` copies, kept identical): new `gtm-gap-finder/SKILL.md` (run the command, read the report, present the top gap with evidence, the "not found" line, the cheapest test, then offer `--apply`); `gtm-icp` step 2 starts from the gap report when one exists; `gtm-market-research` section 2 points at `gtm_evidence` instead of hand-reading; `commands/gtm.md` adds **gaps** `<url>` and makes `start` mention it; `CLAUDE.md` first-time step and rules ("a gap is a hypothesis until five conversations or one post confirm it").
- Config: `gtm.gaps: { sources: string[], rivalApps: {name, appStoreId}[], communities: string[] }` in `GtmSchema` (`src/config/schema.ts`), all optional.

### Reused

`fetchSiteText`/`htmlToText` (`src/init.ts`), `httpFetcher`, `mapLimit`, `parsePage`, `Fetcher` (`src/gtm/html.ts`), `askClaudeJson` (`src/llm/client.ts`), the fence helper in `src/analyze/extract.ts`, `openChrome` (`src/engines/browser/cdp.ts`), `renderedFetcher` (`src/gtm/render.ts`), `mergeSelectors`/override loading (`src/engines/browser/driver.ts`), `MIGRATIONS` (`src/db/db.ts`), `upsertPrompts`, `addLog` for a `products` row (`customers=` from the chosen gap), `jobBudget` pattern (`src/engines/run.ts`), `fmt.ts` helpers for percentages.

## Honesty rules built in

- A quote must exist verbatim in collected evidence or the cluster is rejected; the report links every quote.
- Blocked or errored sources are printed as such in the Sources table; spread is computed over working sources only.
- Thin clusters (< 5 items) are shown, not ranked. "Not found" lines name the missing evidence.
- Fit is judged only from the product card, and the card line it relies on is printed; "coming soon" features count as limits, not features.
- Every gap is labelled **hypothesis** with the cheapest test; `--apply` writes personas as hypotheses (`note: from gaps <date>`).
- Review sites are read at human pace through the person's own Chrome profile; the README terms section gains a line about it.

## Build order (four local commits, no push)

1. **Collectors + store**: types, seeds, HTTP collectors with injected fetchers, migration 3, `gtm_evidence`, Sources table. Tests on recorded fixtures per source (saved JSON responses, no network).
2. **Product card + clustering + scoring + report**: `product.ts`, `cluster.ts` with zod rejection tests (hallucinated quote id, bad JSON), `score.ts` pure tests (blocked source does not lower spread; thin cluster unranked; undated items), `renderGaps` snapshot, `gaps` CLI and `gtm_gaps` MCP.
3. **Chrome review reader**: `review-sites.ts`, `review-selectors.json` + override, blocked detection, serial pacing; a `test/live/gaps.test.ts` under `pnpm test:live`.
4. **Apply + skills + docs**: `apply.ts` with per-item confirmation, `start --gaps`, `gtm-gap-finder` skill, routing, ICP/research skill updates, README ("Find the gap first" section, 29 tools), CLAUDE.md, TODOS (Google Play, Product Hunt API, weekly "new complaints"), version 0.4.0 in the three manifests.

## Verification

- `npx tsc --noEmit`, `pnpm test` (new: `test/gaps.test.ts` for seeds, each collector against a fixture, dedup, score, cluster schema rejection, report render; `test/run.test.ts` migration 3 from a v0.3 DB), `pnpm build`, `claude plugin validate` for plugin and marketplace.
- Offline end to end: `getfound gaps <url> --sources hn,stackexchange,suggest --no-chrome` on a real product URL on this machine; the report must list sources with status and link every quote; open three quotes and confirm they exist.
- Chrome path: `pnpm test:live` gaps test with the signed-in profile; a G2 page for one rival returns reviews or an honest `blocked`.
- `--apply` dry run: shows the personas/topics/prompts it would write and asks per item; `getfound prompts validate` passes on the prompts it adds; `getfound snapshot` records the change.
- Rule check: a fabricated quote id in a mocked Claude response is rejected (unit test); a blocked collector leaves spread unchanged (unit test).

## Not in scope

Google Play reviews (no keyless feed), LinkedIn or X posts (terms and gating), job-post mining, paid demand numbers, the weekly "new complaints" section (store is ready for it; add later), automatic config writes without confirmation.
