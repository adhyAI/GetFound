---
name: gtm-question-map
description: Finds what ideal customers search and ask AI assistants, checks demand honestly, and ranks which questions to answer first with `getfound questions rank`. Use when the user asks "what are people searching for", "keyword research", "search volume", "what should we write about", "topics for X", or "prompts to track".
---

# Question map

Input: one buyer from gtm-icp. Output: 20 to 50 real questions, ranked, each with one page to answer it. The commercial ones also become AEO prompts.

## 1. Collect real questions

Use at least four sources, and note where each question came from:

1. Search Console queries, if the site has any
2. Sales calls, emails and the FAQ customers really ask
3. Search suggestions: open `https://suggestqueries.google.com/complete/search?client=firefox&gl=us&hl=en&q=<seed>` in a browser. Try 10 to 15 starting phrases, plus "vs", "cost", "for", "without", "best"
4. "People also ask" and related searches
5. Forums and communities the buyer uses
6. Bing Webmaster Tools, which shows queries behind AI citations
7. Questions rivals' pages answer badly
8. The fan-out queries AI engines issued while answering your prompts (`aeo_raw_runs` → fanouts): these are the sub-questions engines actually search

Drop suggestions that mean something else. "AI" also completes to Airbnb and aircraft.

## 2. Check demand honestly

| Source | Gives | Needs |
| --- | --- | --- |
| Search Console | Real impressions for this site | Site access |
| Google Keyword Planner | Monthly ranges | Google Ads account |
| Ahrefs, Semrush and similar | Estimated monthly volume | Paid plan or connector |
| Suggestions | Proof that people type it, no number | Nothing |
| Google Trends | Rising or falling | Nothing |

Write the number, its source and the date. With no source, write **unknown** (leave `demand` blank). Never estimate a volume. Low volume is fine when the buyer is valuable, and AI prompts are longer than searches, so many have no volume at all.

## 3. Group by page

Questions with the same answer share one page. Check: do the same results appear for both? If so, merge them. One page owns each question.

## 4. Rank

Score 0 to 5 and run `getfound questions rank questions.csv [--log]` (columns `question, fit, proof, win, demand`, plus any of `buyer, stage, source, page, format`) or the `gtm_rank_questions` tool:

- **fit**: would OUR buyer ask this, near a decision?
- **proof**: do we have something original to add, such as data, a test or experience?
- **win**: are today's answers weak, old or biased?
- **demand**: 5 strong, 1 faint, blank if unknown

Fit counts double. A question with fit under 3 or proof under 2 is not written, however popular it is.

## 5. Cover the whole path

Include some of each: problem ("why does..."), options ("best X for Y"), comparison ("X vs Y"), cost, how-to, doubt ("is X worth it"), and brand questions.

## Deliver

A table with question, buyer, stage, source, demand, scores, page and format. Recommend the first three and say why. Log them (`--log` writes the `questions` tab). Then add the commercial "options" and "comparison" questions to the AEO prompt library (`getfound prompts add "<text>" --topic <id> --type discovery|competitor`) so visibility is measured for exactly the questions you plan to win.
