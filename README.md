# GetFound

**Open-source go-to-market engine for AI startups, run from your own Claude.** It measures how ChatGPT, Perplexity, Gemini, Claude and Google AI Mode mention, rank and cite your brand (AEO, captured from *your own browser* and scored with the public formulas the enterprise tools use), and it runs the rest of the growth loop around that number: market research, ICP, positioning, campaigns, an agent editorial desk you approve, site audit, buyer-question ranking, articles, publishing, link earning, search performance, events, funnels, tracked links, A/B tests, publish checks and a growth log. No SaaS, no front end, no back end: a CLI, a local SQLite file, a typed library and a Claude Code plugin.

```
npm i -g https://github.com/adhyAI/GetFound/tarball/main   # until the npm package is published, install straight from GitHub
getfound start https://yoursite.com               # the first hour: config, prompts, site audit, engine check, first capture, baseline date
getfound login                                    # sign in once to the engines in a dedicated Chrome profile (start tells you when)
getfound schedule --install                       # one daily run at 03:00 (Task Scheduler / launchd / cron)
getfound dashboard                                # visibility (with interval) · rank · share of voice · position · citations · sentiment
getfound weekly                                   # the weekly page: numbers, what changed, capture health, desk, one next action
```

`getfound start` is idempotent: run it again and it skips what is done. Underneath it are the single commands (`init --from-url`, `prompts generate`, `audit`, `doctor --engines`, `run --limit 2`), which you can also run one at a time.

In Claude Code: `/aeo` runs the measurement loop, `/gtm start <url>` runs the growth loop. Requires Node ≥ 22.13 and Chrome (or Edge/Brave/Chromium). Claude is used for prompt generation, brand discovery, sentiment, recommendations and the skills: through `ANTHROPIC_API_KEY` **or** the `claude` CLI you already have.

---

## Why

[Profound](https://www.tryprofound.com/) and similar platforms are enterprise-only. Their *method* is public, and nothing in it needs a hosted service. GetFound reimplements that method end to end, then adds the operating playbooks a founder needs to act on the numbers, so a solo founder, a vibe coder or a small team can run a real GTM program for free, on their machine, with their Claude.

## Two loops, one tool

**Measure (AEO).** `/aeo setup → run → dashboard → competitors → citations → diagnose → weekly → capture`

| Profound feature | GetFound |
|---|---|
| Answer Engine Insights / prompt tracking (daily, front-end capture) | `getfound run` via your Chrome over CDP; 1 execution = prompt × engine × region × persona per ET day; idempotent and resumable |
| Visibility score, rank, share of voice, average position | exact formulas, per engine then equal-weight average (`src/metrics/compute.ts`, unit-tested) |
| Citation share / coverage, 7 citation categories | rule-based classifier + your overrides (`citationRules`) |
| Sentiment (claim-based, themes) | Claude extracts positive/negative claims per brand |
| Competitor benchmarking, include/exclude lists, unmapped brand suggestions | `getfound competitors`, `excludeBrands`, unmapped list on the dashboard |
| Prompt Designer: topics, six prompt types, intent tags, personas, regions | `getfound prompts generate|add|import|validate` with the six-type validator |
| Query fan-out | captured when the engine UI exposes its searches and from APIs |
| Dashboards with filters, exports | terminal dashboard + Markdown report, filters by period/topic/tag/engine/persona/intent, `getfound export` |
| "Why past numbers change" (answers stored once, config applied at read time) | same design; `getfound snapshot`, `getfound reanalyze` |
| Diagnose a visibility drop (six questions) | `getfound diagnose`, plus the know/trust matrix and off-page order in the `aeo-diagnose` skill |
| AI Marketer / Agents: weekly opportunities → briefs | `getfound recommend` (Claude), `/aeo weekly` |
| REST API + MCP | library exports + `getfound-mcp` MCP server (29 tools) |

**Grow (GTM).** `/gtm start <url>` follows the DATE loop (Diagnose → Analyze → Take a different path → Experiment) and never starts with content.

| Module | Skills (`/gtm …`) | Commands behind them |
|---|---|---|
| Audience map | `gtm-gap-finder`, `gtm-market-research`, `gtm-icp` | `getfound gaps <url> [--apply]`, `getfound log add products` |
| Content engine | `gtm-scene-finder`, `gtm-creative-strategy`, `gtm-campaign`, `gtm-idea-to-post`, `gtm-editorial-desk` (agents `lens-writer`, `fact-checker`, `desk-editor`), `gtm-site-studio`, `gtm-demo-video` | `getfound desk list|queue|approve|status`, `getfound article check`, `getfound link` |
| Search and AI answers | `gtm-search-lead`, `gtm-site-audit`, `gtm-question-map`, `gtm-article-writer`, `gtm-publish-index`, `gtm-link-earner`, `gtm-search-performance` (+ the `aeo-*` skills for measurement) | `getfound audit`, `getfound page-check`, `getfound questions rank`, `getfound performance`, `getfound citations` |
| Campaign engine | `gtm-campaign`, `gtm-publish-check` | `getfound link --log`, `getfound log add content` |
| Pipeline engine | `gtm-funnel-outreach`, `gtm-event-finder` | `getfound link`, `getfound log add events` |
| Learning | `gtm-test-and-learn` | `getfound ab size|read`, `getfound lessons`, `getfound log add lessons` |

### Find the gap first

Picking an ideal customer is the hardest step after shipping, and the public web already holds the evidence. `getfound gaps <url>` reads the product's own site into a product card (what it does, what it does not, who pays), then collects complaints and "is there a tool that…" threads from Hacker News, Stack Exchange, GitHub issues on rival repos, Reddit, the App Store reviews of rivals and Google suggestions, plus 1–3 star reviews on G2, Capterra, Trustpilot and Product Hunt read through your own Chrome profile at human pace. Claude clusters the evidence into problems in buyers' words and judges fit from the product card only; code de-duplicates, verifies that every quoted id exists, and scores each cluster by evidence, source spread, recency, rivals blamed and fit, with every part printed. The report (`.getfound/reports/gaps-<host>-<date>.md`) links every quote, lists blocked sources as blocked, shows thin clusters without ranking them, names what was *not* found, and ends each gap with the cheapest test. A gap is a hypothesis until five conversations or one post confirm it. `getfound gaps <url> --apply` then turns the gap you choose into personas, topics and prompts, with a yes per item at the keyboard; `getfound start <url> --gaps` folds it into the first hour.

The **editorial desk** is the one place with a hard rule in code: writer agents queue articles as `review`; the fact-checker and editor agents can send them back; only you, at the keyboard, run `getfound desk approve <id>`. The MCP tools cannot set `approved`, and `published` is refused without a prior approval.

## How the numbers are defined

Replicated from Profound's public documentation; every metric is computed **per engine and then averaged with equal weight** (pooling runs first is wrong):

- **Visibility** = answers mentioning you ÷ answers mentioning *any* brand (answers with no brand excluded).
- **Share of voice** = your mentions ÷ all brand mentions (each brand once per answer).
- **Average position** = mean of your position among brands (first = 1), over engines where you appeared.
- **Citation share** = citations of your domains ÷ all citations. **Cited in** = % of answers with ≥1 owned citation.
- **Sentiment** = positive claims ÷ all claims about you (positive + negative = 100%).
- **Rank** = your place among tracked brands by visibility. At topic level, use rank as the primary signal.

Variability is handled by aggregation and time, not repeat sampling: wait ~7 days for a baseline, learn your normal daily movement, and treat a move as real only when it holds on the next reading, shows on more than one engine, and exceeds normal movement.

**Uncertainty is printed, not implied.** The prompt is the statistical unit. Every visibility number comes as `46% (32–68%, 6 prompts)`: a 95% interval from a seeded bootstrap over days, plus the count it rests on. The dashboard also prints the **minimum detectable effect**, the smallest week-over-week move the current data could tell from noise, so you know what a "3-point gain" is worth before you celebrate it. With fewer than 7 days of data every surface says "no baseline yet"; with fewer than 5 prompts or one engine it says so too. `getfound diagnose` calls a move real only when a paired test over prompts finds it on at least two engines and it exceeds 3 points. The method is written out in [`docs/statistics.md`](docs/statistics.md).

GTM numbers follow the same honesty: search volume is **unknown** unless a source gives it; an A/B result is **proven** only when `getfound ab read` says chance is unlikely *and* the sample was planned; the growth log takes real counts only and never zero for unknown.

## The six prompt types

| Type | Names brand? | Must | Example |
|---|---|---|---|
| discovery | no | commercial, trigger word, returns a list | *best project management tools for a small agency?* |
| competitor | you + 1 rival | use case + explicit recommendation ask | *A or B for a 10-person agency? Which would you recommend?* |
| validation | yes | yes/no about one capability | *Does A integrate with QuickBooks?* |
| accuracy | yes | checkable fact | *How much does A cost per month?* |
| sentiment | yes | pros and cons | *Pros and cons of A?* |
| market_perception | no | how the category is framed | *How should an agency evaluate PM tools?* |

`getfound prompts generate` produces this mix per topic and rejects prompts that fail their bar. Every prompt carries an `intent:` tag; filter with `--intent commercial` so informational prompts don't dilute buying visibility.

## How capture works

- **Default (`--driver cdp`)**: GetFound starts your installed Chrome with a dedicated profile (`~/.getfound/chrome-profile`) and a DevTools port, opens one tab per engine, types each prompt like a user, waits for the answer to finish, and stores the answer text, outbound links (citations), any visible search queries (fan-outs) and a screenshot. You sign in once with `getfound login`. This is front-end capture, what a person sees.
- **Claude in Chrome**: with the plugin, `/aeo capture` makes your Claude drive the engines and store answers through the MCP tool `aeo_ingest_answer`. Zero setup, slower.
- **APIs (`--driver api`)**: OpenAI Responses (web search), Perplexity Sonar, Gemini (Google Search grounding), Anthropic (web search) when the corresponding keys are set. Fast and schedulable, but API answers are not identical to what users see; GetFound labels the driver on every execution.

**Every execution has a status**, and the run never pretends. `ok` is an answer; `empty` is a real answer with no text (not a failure); `blocked` is a login wall or captcha (the engine stops after 2 in a row: run `getfound login`); `selector_miss` means the UI changed and the selectors no longer match (stops after 3 in a row: run `getfound doctor --engines`); `error` is an exception, recorded with its message. The run continues on the other engines, prints counts per engine, and exits with code 2 when any row failed. A failed row never overwrites an `ok` row for the same prompt and day. Answers still streaming at the timeout are stored as `ok` with `truncated=1` and left out of the metrics unless you pass `--include-truncated`. Every run appends one line to `.getfound/logs/runs.jsonl`.

**Checking the engines.** `getfound doctor --engines` asks each configured engine one public question, judges whether it found the input, read an answer and (for Perplexity and Gemini) cited sources, and prints a matrix. Nothing is stored. `--public` runs it in a fresh, signed-out window to tell login problems from selector problems. `GETFOUND_DEBUG=1` (or `--debug`) writes a per-step trace to `.getfound/logs/debug-<date>.log`.

**Fixing selectors.** Engines redesign their UIs. Selectors live in `src/engines/browser/selectors.json`; drop a `~/.getfound/selectors.json` with the same shape to override without upgrading (it is deep-merged per engine and field, and `doctor` marks the engines it touches), and please send a PR.

**Terms of use.** Browser capture uses your own accounts on your own machine. GetFound types at a human pace, runs the engines one after another by default (`browser.parallelEngines: true` to change that), and runs each prompt once a day. Automating a consumer UI may still be restricted by an engine's terms, and an engine can rate-limit or suspend an account; that is your call to make. We recommend dedicated accounts for the GetFound Chrome profile rather than your personal ones, and keeping the daily job within `browser.maxDailyMinutes` (default 180; `getfound run --plan` shows the estimate). The API driver (`--driver api`) is the sanctioned alternative, and `/aeo capture` (you or your Claude at the keyboard) is the slowest and safest.

## The GTM commands

| Command | What it does |
|---|---|
| `getfound gaps <url> [--sources hn,stackexchange,github,reddit,appstore,suggest,g2,capterra,trustpilot,producthunt] [--max n] [--no-chrome] [--apply [--gap n] [--yes]]` | the gap finder: product card → public evidence → Claude clusters (quote ids verified) → code scores (evidence, spread, recency, rivals blamed, fit) → ranked report with every quote linked and a Sources table; `--apply` writes personas, topics and prompts from one gap after a yes per item. Evidence accumulates in `gtm_evidence`. |
| `getfound audit <url> [--render] [--json]` | robots.txt (incl. which AI crawlers are blocked), sitemap, status + canonical of every sitemap URL, 60 pages read in depth; problems ranked reachable → one address → indexed → readable → distinct → useful, each with why and the exact fix; homepage read as a buyer. `--render` reads through Chrome for JavaScript sites. Saved to `.getfound/reports/`. |
| `getfound page-check <urls…>` | three gates for a page you want AI to cite: fetched (robots for OAI-SearchBot/PerplexityBot/Claude-SearchBot/Googlebot, status, noindex, canonical), chosen (title, description, sources, date, author), lifted (one H1, specific headings, short first sentences, tables, numbers) |
| `getfound questions rank <csv> [--log]` | buyer questions scored 2×fit + proof + win (+ demand); fit < 3 or proof < 2 = skip |
| `getfound performance <Pages.csv> [--before old.csv]` | Search Console export sorted into falling → refresh, position 4–15 → improve, seen-not-clicked → title, weak → proof/links, working, too early |
| `getfound ab size <base> <target>` · `getfound ab read <nA> <convA> <nB> <convB> [--log bet]` | sample size at 95%/80%; two-proportion test with interval and an honest verdict |
| `getfound article check <file.md>` | front matter, 40–60-word answer first, tables without empty cells, alt text, ≥3 sources, ≥2 own links, link words, referral disclosure, numbers without links, filler, em dashes, placeholders |
| `getfound log add|list|tabs`, `getfound lessons` | the growth log: products, content, tests, questions, articles, visibility, links, events, lessons (hint → rule after it holds twice → retired) |
| `getfound desk list|show|queue|approve|status` | the editorial desk queue; approval is yours alone |
| `getfound link <url> --angle ABC --format post --variant a --source linkedin [--affiliate url] [--log piece]` | `utm_campaign=<product>-<yyyy>-<mm>`, `utm_content=<angle>-<format>-<version>-<mmdd>`, and the partner link carrying the same code as sub-id |

All of them are also MCP tools (`gtm_gaps`, `gtm_gaps_read` (read-only; applying a gap is keyboard-only), `gtm_site_audit`, `gtm_page_check`, `gtm_rank_questions`, `gtm_search_performance`, `gtm_ab_size`, `gtm_ab_read`, `gtm_article_check`, `gtm_log_add`, `gtm_log_list`, `gtm_lessons`, `gtm_desk_*`, `gtm_tracked_link`) and library exports. The `gtm:` section of `getfound.config.yaml` holds relationship and disclosure, markets, channels, tracking, lenses, voice cards, publishing target and words the brand never uses (see `examples/getfound.config.yaml`).

## Four ways to run it

**1. Open this folder in Claude Code (no install).**
```
git clone https://github.com/adhyAI/GetFound && cd GetFound
pnpm i && pnpm build
claude                     # then: "grow signups for https://mysite.com"  — or  /gtm start https://mysite.com
```
`CLAUDE.md` tells Claude both loops, `.mcp.json` loads the `aeo_*` and `gtm_*` tools, and `.claude/` provides `/aeo`, `/gtm`, the skills and the three desk agents. Your data stays in `./.getfound/`.

**2. Install the CLI globally** and use it from any project folder (Claude Code or plain terminal).
```
npm i -g https://github.com/adhyAI/GetFound/tarball/main
getfound start https://mysite.com
```

**3. Install the plugin** (recommended once you want `/aeo` and `/gtm` everywhere).
```
/plugin marketplace add adhyAI/GetFound
/plugin install getfound
```

**4. Claude Desktop (chat, not code).** The same MCP server works in the Claude desktop app. After a `getfound init` in some folder, add to `claude_desktop_config.json`:
```json
{ "mcpServers": { "getfound": {
    "command": "npx", "args": ["-y", "-p", "https://github.com/adhyAI/GetFound/tarball/main", "getfound-mcp"],
    "env": { "GETFOUND_ROOT": "C:/path/to/your/brand-folder" } } } }
```

### Signing in to the engines (once)
Every engine now gates answers behind an account. `getfound login` opens a **dedicated Chrome profile** (`~/.getfound/chrome-profile`, separate from your daily browser) with a tab per engine; sign in and close the window. Cookies persist for weeks. `getfound login --check` reports which engines are signed in. `getfound start` never opens that window on its own; it tells you when to run `login` (or pass `--login`). If you would rather not automate your own accounts, use `/aeo capture` or `--driver api`.

### Running it every day
`getfound schedule --install` registers a daily job (Windows Task Scheduler, macOS launchd, or crontab) that runs `getfound daily`: today's executions, then the engine check, both logged to `.getfound/logs/run-<date>.log`. `getfound schedule --print` shows the exact entry without installing it. The machine has to be awake at that hour.

## The founder journey

Day 0: `getfound start <url>` (or `/gtm start <url>` in Claude Code): a reviewed config, the prompt library, the site audit's top fixes, a verified engine check, the first two answers, and the date the baseline will be ready. Days 1–5: angle and page, first content through the desk, publish-check, tracked links, first test live. Day 7+: a visibility baseline with its interval, who wins each topic, which pages AI cites. Weekly: `getfound weekly` (or `/aeo weekly`) and `gtm-test-and-learn` turn results into one action with an owner and a check, and one lesson in the log; `getfound lessons --export` keeps the rules in `.getfound/LESSONS.md`, which your project's `CLAUDE.md` includes so Claude follows them. Monthly: search performance, visibility trend, recheck the diagnosis; the constraint moves as you grow.

## Data

Everything lives in `./.getfound/`: `getfound.db` (SQLite via Node's built-in `node:sqlite`: executions, mentions, citations, claims, `gtm_log`, `desk_articles`, `gtm_evidence`), `screenshots/`, `reports/`, `briefs/`. Answers are immutable; derived rows are recomputable (`getfound reanalyze`). `getfound export --format json|csv|md`; `getfound log list <tab> --json` for a spreadsheet.

## Library

```ts
import { loadConfig, openDb, buildSummary, runAll, siteAudit, rankQuestions, abRead, checkArticle, trackedLink } from "getfound";
const cfg = loadConfig(); const db = openDb();
await runAll(db, cfg, { engines: ["chatgpt"], limit: 5 });
console.log(buildSummary(db, cfg, { from: "2026-12-01" }).headline);
const audit = await siteAudit("https://example.com", { max: 30 });
```

## Development

```
pnpm i && pnpm build && pnpm test      # 98 tests, no network: formulas, statistics, run statuses and migrations, start chain, schedule entries, weekly page, GTM scoring, desk rules, gap finder (collectors on fixtures, fabricated quotes rejected, scoring, review reader, apply)
pnpm test:live                         # drives the real engines and one review site through the signed-in profile (needs a config and `getfound login`)
node dist/cli.js doctor --engines
```

MIT. Metric definitions and the AEO operating loop follow publicly documented material from Profound (docs.tryprofound.com, university.tryprofound.com); the GTM playbooks are adapted from the LotosAI growth plugin, whose search skills were in turn informed by geo-seo-skills (zhuyansen, MIT), marketingskills (coreyhaines31, MIT), seo-aeo-agent-skills-tools (savenjudesajen, Apache-2.0) and seo-agent-skills (akootahq, MIT). GetFound is not affiliated with Profound. Legal notes in `gtm-publish-check` are general information, not legal advice.

## Status & notes (v0.4.0, 2026-12-30)

v0.4 adds the gap finder (`getfound gaps`): start from public evidence of pain instead of a guessed customer; the plan is in `docs/designs/getfound-v0-4.md` and the deferred items (Google Play reviews, the Product Hunt API, a weekly "new complaints" section) in `TODOS.md`. v0.3 is about trust and the first hour: every execution has an honest status and the run never overwrites a good answer with a failure; every visibility number carries a 95% interval and the smallest move the data could detect (`docs/statistics.md`); `getfound start <url>` runs the first hour end to end; `schedule --install` and `weekly` make it a habit. The design is in `docs/designs/getfound-v0-3.md`; deferred work is in `TODOS.md`.

**Verified on this machine**
- AEO loop on stored answers: `init` → `prompts add/import` → `ingest` → `dashboard`, `competitors`, `citations`, `prompts-report`, `diagnose`, `weekly`, `export`, `run --plan`, `doctor`; prompt generation and config proposal through the `claude` CLI.
- GTM commands against real inputs: `audit https://cal.com` (33,911-URL sitemap, 150 status-checked, 12 read in depth, 68 s), `page-check` on live pages, `questions rank`, `performance`, `ab`, `article check`, `log`, `lessons`, `desk` (approval refused through MCP, published refused before approval), `link`.
- 98 unit tests (status sequences, stop rules, no-overwrite upsert, v0.2 database migration, bootstrap intervals pinned to seeded values, injection fence, start chain with every failure row, schedule entries with hostile paths, weekly next-action order); MCP server lists 29 tools; `claude plugin validate` passes for the plugin and the marketplace.
- Browser driver against live ChatGPT, Perplexity, Gemini and Claude: finds the input, types, submits, and correctly reports **blocked** when signed out.
- Gap finder on a real site without a config (`gaps https://cal.com --sources hn,stackexchange,suggest`): ranked gaps with linked Hacker News quotes, Reddit reported `blocked` (HTTP 429), suggestions capped at 40; with a scratch config and the Chrome profile (`--sources g2,trustpilot --max 20`): 40 G2 and 52 Trustpilot items over 7 pages each, praise filtered, duplicates across pages removed, dates and ratings reported as unreadable when the page hides them.
- The `claude` CLI is now launched without a shell on Windows (the npm shim is resolved to `cli.js`), which also fixes the analyze pipeline there; `cmd.exe` had mangled the `<answer-data>` fence.

**Not yet verified — help wanted**
- Answer / citation / fan-out selectors on the *signed-in* UIs of each engine (`pnpm test:live` and `getfound doctor --engines` are the checks); Google AI Mode and AI Overviews capture; API drivers with live keys; the installed schedule on macOS and Linux (rendered and unit-tested, not run).
- `getfound audit --render` on a JavaScript-only site (code path shares the engine driver's Chrome session).
- The demo-video scripts (`plugin/skills/gtm-demo-video/scripts`, Python + ffmpeg + a TTS model) were carried over, not re-run here.
- Review-site selectors for Capterra and Product Hunt (G2 and Trustpilot were read live); `gaps --apply` end to end on a real config (unit-tested: proposal, per-item choices, snapshot, log row).

**Known limitations**
- The browser driver records the configured region label but cannot change where Chrome is located.
- Prompt Volumes (panel-based demand data) is not reproducible without licensed panels; `questions rank` takes demand as an input you source.
- The site audit is a tag tokenizer, not a browser, unless `--render` is used; "indexed" can only be confirmed in Search Console.
- The gap finder reads public pages through your own browser profile at human pace, one tab at a time, and stores only short quotes with their links; it does not bypass login walls or captchas (those are reported as `blocked`). Google Play has no keyless review feed, so it is not a source.

**Roadmap**
v0.3: `getfound logs` (AI bot traffic from server/CDN logs with crawler verification), Slack alerts, single-file HTML report, Search Console API connector so `performance` needs no export. v0.5: FactCheck accuracy score against a knowledge base, more engines (Copilot, Grok, DeepSeek), a weekly "new complaints" section from `gtm_evidence`.
