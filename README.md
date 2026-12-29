# GetFound

**Open-source AEO (Answer Engine Optimization) engine.** See how ChatGPT, Perplexity, Gemini, Claude and Google AI Mode mention, rank and cite your brand — captured from *your own browser*, scored with the same public formulas the enterprise tools use — and get told what to do about it. No SaaS, no front end, no back end. A CLI, a local SQLite file, and a Claude Code plugin so your Claude can run the whole program for you.

```
npm i -g https://github.com/adhyAI/GetFound/tarball/main   # until the npm package is published, install straight from GitHub
getfound init --from-url https://yoursite.com     # Claude proposes category, competitors, topics, personas
getfound prompts generate                         # six-type prompt library, validated
getfound login                                    # sign in once to the engines in a dedicated Chrome profile
getfound run                                      # today's executions: prompt × engine × region × persona
getfound dashboard                                # visibility · rank · share of voice · position · citations · sentiment
getfound recommend                                # weekly action brief with owners and measurable checks
```

Requires Node ≥ 22.13 and Chrome (or Edge/Brave/Chromium). Claude is used for prompt generation, brand discovery, sentiment and recommendations: it works through `ANTHROPIC_API_KEY` **or** the `claude` CLI you already have with Claude Code.

---

## Why

[Profound](https://www.tryprofound.com/) and similar platforms are enterprise-only. Their *method* is public — formulas in their docs, the operating loop in Profound University — and nothing in it needs a hosted service. GetFound reimplements that method end to end so a solo founder, a vibe coder or a small team can run a real AEO program for free, on their machine, with their Claude.

## What you get

| Profound feature | GetFound |
|---|---|
| Answer Engine Insights / prompt tracking (daily, front-end capture) | `getfound run` via your Chrome over CDP; 1 execution = prompt × engine × region × persona per ET day; idempotent and resumable |
| Visibility score, rank, share of voice, average position | exact formulas, per engine then equal-weight average (`src/metrics/compute.ts`, unit-tested) |
| Citation share / coverage, 7 citation categories | rule-based classifier + your overrides (`citationRules`) |
| Sentiment (claim-based, themes) | Claude extracts positive/negative claims per brand |
| Competitor benchmarking, include/exclude lists, unmapped brand suggestions | `getfound competitors`, `excludeBrands`, unmapped list on the dashboard |
| Prompt Designer: topics, six prompt types, intent tags, personas, regions | `getfound prompts generate|add|import|validate` with the six-type validator |
| Query fan-out | captured when the engine UI exposes its searches (ChatGPT, Perplexity, Claude, AI Mode) and from APIs |
| Dashboards with filters, PDF export | terminal dashboard + Markdown report, filters by period/topic/tag/engine/persona/intent |
| "Why past numbers change" (answers stored once, config applied at read time) | same design; `getfound snapshot` records config versions; `getfound reanalyze` recomputes |
| Diagnose a visibility drop (six questions) | `getfound diagnose` |
| AI Marketer / Agents: weekly opportunities → briefs | `getfound recommend` (Claude), `/aeo weekly` skill |
| REST API + MCP | library exports + `getfound-mcp` MCP server |

Not in v0.1 (planned): agent/bot log analytics, FactCheck accuracy score, on-page site audit, alerts, HTML export, more engines (Copilot, Grok, DeepSeek). Prompt Volumes (panel data) is not reproducible without licensed panels.

## How the numbers are defined

Replicated from Profound's public documentation; every metric is computed **per engine and then averaged with equal weight** (pooling runs first is wrong):

- **Visibility** = answers mentioning you ÷ answers mentioning *any* brand (answers with no brand excluded).
- **Share of voice** = your mentions ÷ all brand mentions (each brand once per answer).
- **Average position** = mean of your position among brands (first = 1), over engines where you appeared.
- **Citation share** = citations of your domains ÷ all citations. **Cited in** = % of answers with ≥1 owned citation.
- **Sentiment** = positive claims ÷ all claims about you (positive + negative = 100%).
- **Rank** = your place among tracked brands by visibility. At topic level, use rank as the primary signal.

Variability is handled by aggregation and time, not repeat sampling: wait ~7 days for a baseline, learn your normal daily movement, and treat a move as real only when it holds on the next reading, shows on more than one engine, and exceeds normal movement.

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

- **Default (`--driver cdp`)**: GetFound starts your installed Chrome with a dedicated profile (`~/.getfound/chrome-profile`) and a DevTools port, opens one tab per engine, types each prompt like a user, waits for the answer to finish, and stores the answer text, outbound links (citations), any visible search queries (fan-outs) and a screenshot. You sign in once with `getfound login`. This is front-end capture — what a person sees — which is the methodology the enterprise tools advertise.
- **Claude in Chrome**: with the plugin, `/aeo capture` makes your Claude drive the engines and store answers through the MCP tool `aeo_ingest_answer`. Zero setup, slower.
- **APIs (`--driver api`)**: OpenAI Responses (web search), Perplexity Sonar, Gemini (Google Search grounding), Anthropic (web search) when the corresponding keys are set. Fast and schedulable, but API answers are not identical to what users see; GetFound labels the driver on every execution.

Regions: the browser driver records the region label you configure but cannot change where Chrome is; API drivers pass the region as user location.

**Fixing selectors.** Engines redesign their UIs. Selectors live in `src/engines/browser/selectors.json`; drop a `~/.getfound/selectors.json` with the same shape to override without upgrading, and please send a PR.

**Terms of use.** Browser capture uses your own accounts on your own machine at human pace. Automating a consumer UI may be restricted by an engine's terms; that is your call. The API driver is the sanctioned alternative.

## Three ways to run it with Claude Code

**1. Open this folder in Claude Code (no install).**
```
git clone https://github.com/adhyAI/GetFound && cd getfound
pnpm i && pnpm build
claude                     # then: "set up AEO tracking for https://mysite.com"  — or  /aeo setup
```
`CLAUDE.md` tells Claude the whole operating loop, `.mcp.json` loads the `aeo_*` MCP tools, and `.claude/commands` + `.claude/skills` provide `/aeo`. Your data stays in `./.getfound/`.

**2. Install the CLI globally** and use it from any project folder (Claude Code or plain terminal).
```
npm i -g https://github.com/adhyAI/GetFound/tarball/main   # until the npm package is published, install straight from GitHub
getfound init --from-url https://mysite.com
```

**3. Install the plugin** (recommended once you want `/aeo` everywhere).
```
/plugin marketplace add adhyAI/GetFound
/plugin install getfound
/aeo setup · /aeo run · /aeo dashboard · /aeo competitors · /aeo citations · /aeo diagnose · /aeo weekly · /aeo capture
```

**4. Claude Desktop (chat, not code).** The same MCP server works in the Claude desktop app. After `npm i -g getfound` and a `getfound init` in some folder, add to `claude_desktop_config.json`:
```json
{ "mcpServers": { "getfound": {
    "command": "npx", "args": ["-y", "-p", "https://github.com/adhyAI/GetFound/tarball/main", "getfound-mcp"],
    "env": { "GETFOUND_ROOT": "C:/path/to/your/brand-folder" } } } }
```
Then ask Claude in chat: "what's my AEO visibility this week?" or "plan today's run". Runs started from chat use the same Chrome profile. (Claude.ai in the browser needs a remote MCP endpoint — planned as `getfound-mcp --http`.)

### Signing in to the engines (once)
Every engine now gates answers behind an account. `getfound login` opens a **dedicated Chrome profile** (`~/.getfound/chrome-profile`, separate from your daily browser) with a tab per engine; sign in and close the window. Cookies persist for weeks. `getfound login --check` reports which engines are signed in. If you would rather not automate your own accounts, use `/aeo capture` (Claude drives the browser you are already signed into via the Claude in Chrome extension) or `--driver api` with API keys.

Skills encode the operating loop (setup → analyze → generate → engineer), the reading order (filter by platform first, rank over score at topic level, high-visibility/low-citation interpretations) and the weekly-brief rules (one of four actions, an owner, a measurable check). The MCP server exposes `aeo_summary`, `aeo_prompts_report`, `aeo_diagnose`, `aeo_recommend`, `aeo_plan_run`, `aeo_run`, `aeo_ingest_answer`, `aeo_raw_runs`.

## Data

Everything lives in `./.getfound/`: `getfound.db` (SQLite via Node's built-in `node:sqlite`), `screenshots/`, `reports/`, `briefs/`. Answers are immutable; mentions, citations and claims are derived and recomputable (`getfound reanalyze`) when you change aliases, competitors or citation rules. `getfound export --format json|csv|md`.

## Library

```ts
import { loadConfig, openDb, buildSummary, runAll } from "getfound";
const cfg = loadConfig(); const db = openDb();
await runAll(db, cfg, { engines: ["chatgpt"], limit: 5 });
console.log(buildSummary(db, cfg, { from: "2026-12-01" }).headline);
```

## Development

```
pnpm i && pnpm build && pnpm test
node dist/cli.js doctor
```

MIT. Metric definitions and the operating loop follow publicly documented material from Profound (docs.tryprofound.com, university.tryprofound.com); GetFound is not affiliated with Profound.

## Status & notes (v0.1.0, 2026-12-28)

**Verified on this machine**
- Full CLI loop on stored answers: `init` → `prompts add/import` → `ingest` → `dashboard`, `competitors`, `citations`, `prompts-report`, `diagnose`, `export`, `dashboard --md`, `run --plan`, `doctor`.
- Metric formulas and validators: 13 unit tests (`pnpm test`).
- Prompt generation through the `claude` CLI (no API key) — correct six-type mix, validated.
- MCP server handshake and tool list (10 `aeo_*` tools).
- Browser driver against live ChatGPT, Perplexity, Gemini and Claude: finds the input, types, submits, and correctly reports **blocked** when signed out. All four engines currently require an account to answer, so `getfound login` is mandatory before the first `run`.

**Not yet verified — help wanted**
- Answer / citation / fan-out selectors on the *signed-in* UIs of each engine. Expect `selectors.json` to need patches as engines ship redesigns; see CONTRIBUTING.md for the 5-step fix. Override locally with `~/.getfound/selectors.json` without rebuilding.
- Google AI Mode (`aimode`) and AI Overviews (`aio`) capture.
- API drivers (`--driver api`) have been written against the current OpenAI Responses, Perplexity Sonar, Gemini and Anthropic APIs but were not exercised with live keys.

**Known limitations**
- The browser driver records the configured region label but cannot change where Chrome is located; API drivers pass the region as user location.
- Prompt Volumes (Profound's panel-based demand data) is not reproducible without licensed panels.
- Agent/bot log analytics, FactCheck, on-page site audit, alerts and HTML export are planned for v0.2+.

**Roadmap**
v0.2: `getfound logs` (AI bot traffic from server/CDN logs with crawler verification), site audit (robots/llms.txt/schema/freshness), Slack alerts, single-file HTML report. v0.3: FactCheck accuracy score against a knowledge base, more engines (Copilot, Grok, DeepSeek, Muse Spark).
