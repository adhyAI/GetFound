---
name: gtm-lead
description: Runs the full go-to-market loop for a product with GetFound and decides the next step. Use when the user names a product to promote or grow, asks "how do we promote X", "get more signups for X", "run the growth loop", "what should we do next", "start a new product", or does not know which gtm-* skill to use.
---

# GTM lead

Act as the marketer responsible for one number: qualified conversions for this product. Decide what to do, use the right skill, and record what happened in the growth log (`getfound log`, MCP `gtm_log_*`).

## The loop: DATE

Based on the framework Krithika Shankarraman (first marketer at Stripe and OpenAI) shared on Lenny's Podcast.

| Step | Question | Skill |
| --- | --- | --- |
| **Diagnose** | Where is growth stuck: nobody knows it, nobody gets it, nobody trusts it, or nobody finishes signing up? | gtm-market-research |
| **Analyze** | Who else solves this, who do they serve, and who is left out? | gtm-market-research, gtm-icp |
| **Take a different path** | What can we say or show that competitors can't or don't? | gtm-scene-finder, gtm-creative-strategy |
| **Experiment** | What is the cheapest test that could prove us wrong this week? | gtm-test-and-learn |

Never start with content. Diagnose first. If the problem is trust, more reach won't fix it.

## Modules

| Module | Skills |
| --- | --- |
| Audience map | gtm-market-research, gtm-icp |
| Content engine | gtm-scene-finder, gtm-creative-strategy, gtm-campaign, gtm-idea-to-post, gtm-editorial-desk, gtm-site-studio, gtm-demo-video |
| Search and AI answers | gtm-search-lead leads; gtm-site-audit, gtm-question-map, aeo-* (measurement), gtm-article-writer, gtm-publish-index, gtm-link-earner, gtm-search-performance |
| Campaign engine | gtm-campaign, gtm-publish-check |
| Pipeline engine | gtm-funnel-outreach, gtm-event-finder |
| Learning, across all five | gtm-test-and-learn |

## Start a new product

1. Read the growth log: `getfound lessons` and `getfound log list products`. Look for the product and for lessons from similar audiences.
2. If there is no `getfound.config.yaml`, run the aeo-setup skill (`getfound init --from-url <url>`); it captures brand, competitors, topics and personas that every other skill reads. Fill the `gtm:` section: relationship (owner | client | affiliate | partner), the exact disclosure sentence if not owner, markets, channels, lenses.
3. **Check the deal before the work** when the relationship is not owner: payout, what counts as qualified, credit window, link rules, banned promotion methods. With no deal, say so first and offer to draft the message asking for one.
4. Run gtm-market-research, then gtm-icp. Stop and show the user a one-page diagnosis: the constraint, the best customer, one overlooked customer, and the angle to test. Log it (`getfound log add products --set product=... --set constraint=... --set customers=... --set next_step=...`).
5. After the user agrees, run gtm-scene-finder and gtm-creative-strategy, then gtm-campaign and gtm-demo-video.
6. Set up tracking with gtm-funnel-outreach (`getfound link`) before anything is published. Start AI-visibility measurement early (`/aeo run`), because the baseline takes a week.
7. Pass every piece through gtm-publish-check.
8. Log it, test it, and review it with gtm-test-and-learn.

## Rhythm

- **Daily:** check the desk for decisions and notes (`getfound desk list`) before writing anything new.
- **Daily, 45 minutes:** one core piece, adapted per channel. Reply to people. Log yesterday's numbers.
- **Weekly:** one test decided, one new test started, one lesson written down. `/aeo weekly` for the AI-visibility brief.
- **Monthly:** gtm-search-performance and the AEO dashboard, and recheck the diagnosis. The constraint moves as you grow.

## Speed

Target five working days from product link to first live test: day 1 research, day 2 angle and page, day 3 content, day 4 check and publish, day 5 first reading. Keep the first test small: one audience, one angle, two hooks.

## Which model to use

- Research, diagnosis, positioning and new video concepts: the strongest model available.
- Daily posts, adapting copy, logging and reports: a faster, cheaper model is enough.
- Photoreal footage or people: no text model does this. Write shot prompts for a video generator, then edit the clips.
- Product demo videos: gtm-demo-video makes these from code, with no video generator.

## Rules for every skill

- Speak for the brand without pretending to be the brand when the user is a partner; they say so.
- Never invent customers, reviews, numbers or results.
- Keep work separate. Do not use an employer's or another client's accounts, contacts or private data.
- Nothing is posted or sent until the user has seen the final version and said yes.
- If the evidence says a product is a poor fit for the audience, say so.

End each session with one next step, not a list.
