---
name: gtm-search-lead
description: Leads the search work with GetFound — being found in Google and cited by ChatGPT, Perplexity, Gemini, Claude and AI Overviews, and turning that into tracked signups. Use when the user asks about "SEO", "AEO", "GEO", "show up in ChatGPT", "answer engine", "organic traffic", "run the search engine for X", "what blog should we write", or doesn't know which search skill to use.
---

# Search lead

Goal: be the page that answers the buyer's question, and turn that visit into a tracked signup. Decide the next step, use the right skill, and record the result.

## The loop

| Step | Question | Skill / command |
| --- | --- | --- |
| 1. Can we be found? | Is the site readable, indexed and trustworthy? | gtm-site-audit (`getfound audit <url>`) |
| 2. Who is it for? | Which buyer, and which one is overlooked? | gtm-icp |
| 3. What do they ask? | Which questions are worth winning? | gtm-question-map (`getfound questions rank`) |
| 4. Who is named today, and why? | Who do AI answers show, what do they cite, and what is stopping us? | aeo-run, aeo-dashboard, aeo-diagnose (`/aeo`), `getfound citations` |
| 5. Write | What can we say that nobody else can? | gtm-article-writer, or gtm-editorial-desk for several readers |
| 6. Publish | Is it live, linked and submitted? | gtm-publish-index (`getfound page-check <url>`) |
| 7. Earn trust | Who should mention or link to us? | gtm-link-earner |
| 8. Read results | What earned visits, citations and signups? | gtm-search-performance (`getfound performance`), `/aeo weekly` |
| 9. Meet buyers | Which event is worth it? | gtm-event-finder |

Never skip step 1. Articles on a site Google can't index properly are wasted.

**First run:** steps 1 to 5 for ONE buyer and ONE article. Show the user the audit, the question list and the draft before doing more. Start `/aeo run` on day one so the visibility baseline (about seven days) is ready when the first page is live.

**Monthly:** 4, 8, then refresh or write. **Quarterly:** 1 and 2 again.

## What is true about AI search

- Google's own guide says AEO and GEO are still SEO. It says llms.txt, splitting text into chunks, rewriting for AI and special schema aren't needed. Don't sell them. Check https://developers.google.com/search/docs/fundamentals/ai-optimization-guide again each quarter.
- Google wants first-hand, original pages. It treats many near-identical pages as spam.
- Engines differ, and studies disagree. Look at what engines cite for THIS topic (`getfound citations`, `aeo_summary` → top cited domains and competitor pages) before choosing a format.
- No one can promise a ranking or a citation. Promise the work and the measurement.

## What gets cited

A 2026 Wix study of 75,000 AI answers found informational questions cite articles most (45.5%), commercial comparisons cite listicles (40.9%), and ready-to-buy questions cite product and category pages (about 40%). Studies disagree on how much Reddit matters, and it varies by engine and month. Your own citation table beats any general figure. Recheck these numbers when they are over six months old.

## Does a mention earn a referral?

- The answer links to your page: yes, if the reader clicks through (and, for partners, then uses the tracked link).
- The answer only names the product: the reader goes straight to the company. Good for an owner, worthless for an affiliate.

So give people a reason to click: a template, calculator, test result or price table that the answer can't hold. For partner work, aim for questions where a neutral third party is the natural source.

## How much to publish

Start with two strong articles a week. Turn each into daily posts with gtm-campaign. Publish more only when quality holds and gtm-search-performance shows that pages get indexed and read. Volume alone hurts. Several sites that all funnel to one place can count as doorway or scaled content abuse (https://developers.google.com/search/docs/essentials/spam-policies); give each site its own audience and purpose.

## Rules

- One site, one topic, one owner. Don't publish the same idea across several sites, and don't link them together to lift rankings.
- Every fact has a source and a checked date. Tests are only called tests if they happened.
- The user reviews and approves before anything goes live.

Log everything (`articles`, `questions`, `visibility` tabs). End with one next step.
