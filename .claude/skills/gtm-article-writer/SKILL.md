---
name: gtm-article-writer
description: Plans and writes articles that answer a buyer's question better than anything else online, with tables, pictures, sources and links, checked with `getfound article check`. Use when the user asks to "write an article", "write a blog post", "content brief", "answer page", "comparison page", "improve this article", or "refresh this page".
---

# Article writer

One question, one page, one thing nobody else has.

## 1. Brief before writing

Read the top five results and what AI answers cite for this question (`getfound citations`, `aeo_prompts_report` for the matching prompt). Then fill in:

- **Question**, buyer and stage
- **Short answer**, in 40 to 60 words
- **What everyone already says**, so it's kept brief
- **Our original part:** a count, test, price check, template, teardown, or lived experience. If there is none, get one or stop
- **Who should not follow this advice**
- **Next step** for the reader (a tracked link from `getfound link`)

Ways to get an original part in a day: compare what ten sources claim and count the disagreements, collect published prices, time a task yourself, interview one practitioner, or publish the template you use. For an AI product, a graded test set or a real bill is gold.

## 2. Structure

1. Title: the question in the reader's words, under about 60 characters
2. The short answer, first
3. The original part, with how it was done and the date
4. The detail, one question per heading, each answer complete in itself
5. A comparison table where the reader is choosing
6. Limits and who it's not for
7. One next step

As long as the answer needs. There is no ideal length.

## 3. Tables

Use one when a reader compares three or more things on the same points. First column is the name, columns are what decides the choice, units in the header, a source link and checked date per row. No empty cells: write "Not published". Use real HTML tables, never a picture of one.

## 4. Pictures

Each picture must show something the words can't: a real screenshot, a chart of our data, a step, a before and after. No decorative stock or AI images. For each: a descriptive file name, alt text that says what it shows, a caption with the point, a set width and height, and a compressed WebP. Hide private data. Use other people's screenshots only when needed for comment, and credit them. For a chart, publish the numbers too.

## 5. Links

- **Out:** link every number to where it came from
- **In:** two to four links to related pages of the same site, with words that say what's there. Then add links TO this page from two older ones
- **Money:** disclose near the top, and mark paid links `rel="sponsored"`

## 6. Voice

Plain and specific, like a person who has done it. Say what's uncertain. Name a real author with a reason to be believed, and only claim experience they have. No filler openings, no hype, no em dashes, no invented quotes.

## 7. Check

Run `getfound article check article.md` (or `gtm_article_check`), fix what it finds, and then read as a skeptical buyer. Open every source again. After that, a second reader reviews it: someone other than the writer checks facts, English and product sense (the editorial desk does this with agents). The user is the final reviewer.

Front matter: `title, description, slug, author, published, updated, question, sources_checked`.

## Refresh

Update a page when facts change, a rival is better, or gtm-search-performance shows a drop. Change something real, then change the date. Never change only the date. After publishing, run `getfound page-check <url>` and expect AI answers to move two to four weeks later; tag the matching prompts (`getfound prompts add … --tags experiment:<slug>`) before the page goes live so the effect can be measured.

## Deliver

The draft, its table or chart, title and description, link list, claims to confirm, and a short social version for gtm-campaign. Then gtm-publish-check and gtm-publish-index. Log the page in the `articles` tab.
