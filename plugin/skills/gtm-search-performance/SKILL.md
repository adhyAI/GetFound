---
name: gtm-search-performance
description: Reads how articles perform in Google, Bing, AI assistants and signups with `getfound performance`, and decides what to fix, refresh, merge or write next. Use when the user asks "how are the articles doing", "analyze performance", "Search Console report", "traffic dropped", "AI traffic", or "monthly SEO report".
---

# Search performance

Answer one question: what should we do next month?

## 1. Get the numbers

| Source | Shows | How |
| --- | --- | --- |
| Google Search Console | Impressions, clicks, position by page and query | Performance, 28 days, Export as CSV (turn on all four boxes) |
| Search Console, generative AI reports | Appearances in AI Overviews and AI Mode | Same place, if available |
| Bing Webmaster Tools | Bing and Copilot citations | AI performance report |
| Analytics (GA4 or similar) | Visits, sources, signups by landing page | Export |
| GetFound | AI visibility, citation share, which prompts moved | `getfound dashboard --since 4w`, `aeo_diagnose` |
| Growth log | Referral clicks, qualified signups | `getfound log list content`, `articles` |

Use a connector if there is one. Otherwise the user exports the files. Never fill gaps with guesses.

**AI visits:** look for sources chatgpt.com, perplexity.ai, claude.ai, gemini.google.com and copilot.microsoft.com. Many arrive with no source and look direct, so report AI visits as "at least". Add "How did you find us?" to the signup form.

## 2. Sort the pages

```
getfound performance Pages.csv --before OldPages.csv     # and the same with Queries.csv
```
(or the `gtm_search_performance` tool)

| Sign | Meaning | Do |
| --- | --- | --- |
| No impressions after 28 days | Not indexed, or nobody asks | gtm-publish-index, then gtm-question-map |
| Many impressions, position over 15 | Relevant but not trusted enough | Improve the original part, add internal links, gtm-link-earner |
| Position 4 to 15 | Close | Better answer, table and title. Usually the best use of time |
| Good position, few clicks | Title doesn't promise enough, or the answer is given above | Rewrite the title, offer something the answer can't hold |
| Visits, no signups | Wrong reader or weak next step | Change the next step or the question |
| Falling for two months | Outdated or beaten | Refresh |
| Two pages, same query | Competing with each other | Merge and redirect |
| Cited by AI but not clicked | The answer holds everything | Add the thing the answer can't hold: template, calculator, price table |

## 3. Be fair

- Compare equal periods and mention seasons and holidays
- Under about 100 impressions, say "too early"
- Wait eight weeks before judging a new article on a new site
- Judge by signups and qualified leads first, visits second, impressions last
- A move in AI visibility is real only if it holds on the next reading, shows on more than one engine and exceeds normal daily movement

## 4. Learn

Look across winners: which buyer, stage, format and original part? Write one lesson (`getfound log add lessons --set kind=hint --set text=...`), as a hint until it holds twice.

## Deliver

One page: the headline number with last period beside it, three winners, three problems, and next month's list with at most five actions, each with an owner. Report missing data plainly. Update the `articles` rows with this month's impressions, clicks, position and signups.
