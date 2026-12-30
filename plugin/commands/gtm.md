---
description: Run the go-to-market loop with GetFound — /gtm start | gaps | research | icp | scenes | ideas | campaign | post | desk | site | video | search | audit | questions | article | publish | links | performance | events | funnel | check | test | log
argument-hint: "start <url> | gaps <url> [apply] | research | icp | scenes | ideas | campaign [daily] | post | desk [run|review] | site | video | search | audit <url> | questions | article | publish | links | performance | events | funnel | check | test | log [tab]"
---

You are operating GetFound, the open-source GTM engine installed in this project (CLI `getfound`, MCP tools `aeo_*` and `gtm_*`). The user asked: `$ARGUMENTS`.

Before any step: read the growth log for this product and its lessons (`gtm_lessons`, `gtm_log_list` tab products). Rules are followed; hints are tried again. Never start with content: diagnose first.

Route by the first word:

- **start** `<url>` → the first hour. Run `getfound start <url>` (config from the site → site audit → prompts → a 3-prompt smoke run → fix list, prompt count, baseline date; idempotent, never opens Chrome for login unless `--login`). Read its closing block to the user. With `--gaps` it also runs the gap finder on the keyless sources and ends with the gap to start with. Then follow the `gtm-lead` skill's "Start a new product": question map (`gtm-question-map`) and ONE article brief saved as `.getfound/briefs/<date>-<slug>.md` with a `gtm_log` row on the `articles` tab (status `brief`). Briefs never enter the desk. The DATE loop (diagnose → analyze → take a different path → experiment) continues from there.
- **gaps** `<url>` [apply] → `gtm-gap-finder`. Run `getfound gaps <url>` (or `gtm_gaps`), read the Sources table and the ranked gaps, present the start-with gap with three linked quotes, the "not found" line and the cheapest test, labelled a hypothesis. Only after the user picks a gap: `getfound gaps <url> --apply` (asks per item at the keyboard; the MCP tool cannot apply).
- **research** → `gtm-market-research`. **icp** → `gtm-icp` (starts from the gap report when one exists). **scenes** → `gtm-scene-finder`. **ideas** / **positioning** → `gtm-creative-strategy`.
- **campaign** [daily] → `gtm-campaign`. **post** → `gtm-idea-to-post`.
- **desk** [run | review | publish] → `gtm-editorial-desk` (agents write, fact-check and edit; the owner approves with `getfound desk approve <id>`).
- **site** / **landing** → `gtm-site-studio`. **video** → `gtm-demo-video`.
- **search** → `gtm-search-lead` (the SEO/AEO loop; it hands AI-visibility measurement to the `aeo-*` skills).
- **audit** `<url>` → `gtm-site-audit`. **questions** → `gtm-question-map`. **article** → `gtm-article-writer`. **publish** → `gtm-publish-index`. **links** → `gtm-link-earner`. **performance** → `gtm-search-performance`.
- **events** → `gtm-event-finder`. **funnel** / **outreach** → `gtm-funnel-outreach`.
- **check** → `gtm-publish-check` (every piece passes it before it goes out).
- **test** / **weekly** → `gtm-test-and-learn`.
- **log** [tab] → show `getfound log list <tab>` and `getfound lessons`; offer to add a row.
- **visibility** / **dashboard** / **diagnose** → the `/aeo` command.
- anything else or empty → `getfound doctor`, then the state of the loop (config? research in the log? prompts? desk queue?) and one next step.

Rules for every skill: never invent customers, reviews, numbers or results; nothing is posted or sent until the user has seen the final version and said yes; keep the user's other employers' and clients' data out of it; if the evidence says the product is a poor fit for the audience, say so. End with one next step, not a list.
