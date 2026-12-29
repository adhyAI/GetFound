---
name: aeo-weekly
description: Produce the weekly AEO action brief with GetFound — opportunities, one of four actions each, owner, competitor pages to study, measurable check — and keep the loop repeatable (cadence, alert, brief, record). Use when the user asks "what should we do", "weekly AEO report", "give me content briefs", or on a weekly cadence.
---

# Weekly brief (SAGE: Generate → Engineer)

1. Make sure data is fresh: `getfound run` has completed today (check `getfound dashboard --since 1d`).
2. Run `getfound recommend` (MCP `aeo_recommend`). It feeds the dashboard, the lowest-visibility prompts and the drop diagnosis to Claude and writes `.getfound/briefs/<date>.md`.
3. Review the brief against these rules before presenting it:
   - Each opportunity has exactly **one** action: CREATE owned content · IMPROVE existing · EARN media/reviews/listicles · ACCEPT structural limit.
   - Each names target prompts (ids), losing platforms, competitor pages AI cites (study their pattern: direct answer in the title, one-line definition, reusable summary line, dated content, entities named next to claims), an **owner** (product marketing → landing pages/messaging; product → integration docs; content → blog/category authority; partnerships → partner pages; PR → press; customer success → reviews/case studies), and a **measurable check** (which prompts/metric should move, expected 2–4 weeks after shipping).
   - Tag the prompts of any experiment **before** shipping (`getfound prompts add … --tags experiment:<name>`), otherwise the effect cannot be measured.
   - Before a CREATE or IMPROVE action ships, run `getfound page-check <url>` on the page: the first failing gate (fetched → chosen → lifted) is the real to-do. Better writing cannot help a page that is not live or blocked in robots.txt.
   - EARN actions go to the gtm-link-earner skill with the cited domains from `getfound citations`; content goes through gtm-article-writer or the editorial desk; everything passes gtm-publish-check.
4. Config hygiene from the brief: add unmapped brands as competitors or to `excludeBrands`; fix rejected prompts; then `getfound reanalyze` and `getfound snapshot --note "<what changed>"`.
5. Keep the loop running: cadence (daily `getfound run`, weekly `/aeo weekly`), alert (run `/aeo diagnose` when visibility moves more than normal), brief (this file), record (append what shipped and when to `.getfound/briefs/LOG.md`).

Present: the three summary bullets with numbers, the top opportunities as a table (action · prompts · owner · check), and the saved path. Offer to draft the first piece of content from the top brief.
