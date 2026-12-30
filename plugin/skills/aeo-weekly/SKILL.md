---
name: aeo-weekly
description: Produce the weekly AEO action brief with GetFound — opportunities, one of four actions each, owner, competitor pages to study, measurable check — and keep the loop repeatable (cadence, alert, brief, record). Use when the user asks "what should we do", "weekly AEO report", "give me content briefs", or on a weekly cadence.
---

# Weekly brief (SAGE: Generate → Engineer)

1. Start with the weekly page: `getfound weekly` (MCP `aeo_weekly`). It writes `.getfound/reports/weekly-<date>.md` with the numbers and their intervals, the minimum detectable effect, what changed this week (prompts lost, gained, new competitor), capture health from `.getfound/logs/runs.jsonl`, the desk, open tests, the rules, and **one next action**. Read its baseline line verbatim: fewer than 7 days means no baseline yet, and the page says so. If capture health is not ok (selector misses, zero ok rows, blocked engines), the next action is to fix capture (`getfound doctor --engines`, `getfound login`) before anything else; do not brief content on top of broken data.
2. Run `getfound recommend` (MCP `aeo_recommend`). It feeds the dashboard, the lowest-visibility prompts and the drop diagnosis to Claude and writes `.getfound/briefs/<date>.md`.
3. Review the brief against these rules before presenting it:
   - Each opportunity has exactly **one** action: CREATE owned content · IMPROVE existing · EARN media/reviews/listicles · ACCEPT structural limit.
   - Each names target prompts (ids), losing platforms, competitor pages AI cites (study their pattern: direct answer in the title, one-line definition, reusable summary line, dated content, entities named next to claims), an **owner** (product marketing → landing pages/messaging; product → integration docs; content → blog/category authority; partnerships → partner pages; PR → press; customer success → reviews/case studies), and a **measurable check** (which prompts/metric should move, expected 2–4 weeks after shipping).
   - Tag the prompts of any experiment **before** shipping (`getfound prompts add … --tags experiment:<name>`), otherwise the effect cannot be measured.
   - Before a CREATE or IMPROVE action ships, run `getfound page-check <url>` on the page: the first failing gate (fetched → chosen → lifted) is the real to-do. Better writing cannot help a page that is not live or blocked in robots.txt.
   - EARN actions go to the gtm-link-earner skill with the cited domains from `getfound citations`; content goes through gtm-article-writer or the editorial desk; everything passes gtm-publish-check.
4. Config hygiene from the brief: add unmapped brands as competitors or to `excludeBrands`; fix rejected prompts; then `getfound reanalyze` and `getfound snapshot --note "<what changed>"`.
5. Keep the loop running: cadence (daily `getfound daily` through `getfound schedule --install`, weekly `/aeo weekly`), alert (run `/aeo diagnose` when the weekly page shows a move larger than the minimum detectable effect on more than one engine), brief (this file), record (`getfound log add lessons` for what was learned, then `getfound lessons --export` so `.getfound/LESSONS.md` and the project `CLAUDE.md` include carry the rules forward; append what shipped and when to `.getfound/briefs/LOG.md`).

Present: the weekly page's next action first, then the three summary numbers with their intervals, the top opportunities as a table (action · prompts · owner · check), and the saved paths. Offer to draft the first piece of content from the top brief.
