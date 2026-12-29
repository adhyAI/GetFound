---
name: gtm-publish-index
description: Gets an approved article live, linked, and found by Google, Bing and AI crawlers, and verifies it with `getfound page-check`. Use when the user says "publish this article", "how do we publish", "get this indexed", "submit the sitemap", "set up Search Console", or "Google can't find my page".
---

# Publish and index

Publish only what the user has approved (desk status `approved`, set by them). Show the final version first.

## Once per site

1. Pick one address, with or without www. Redirect the other to it with a 301. Canonical tags, sitemap and internal links all use that address.
2. Verify the site in **Google Search Console** and **Bing Webmaster Tools**, and send the sitemap to both. Bing can import from Google.
3. In Search Console, make sure the site is included in Google's generative AI features.
4. robots.txt allows the search crawlers: Googlebot, Bingbot, OAI-SearchBot, PerplexityBot, Claude-SearchBot. Training crawlers, such as GPTBot and Google-Extended, are a separate choice for the user. Check each company's current crawler names. `getfound audit` reports what robots.txt blocks.
5. The sitemap is generated from live pages only, with true dates.
6. Visitor analytics is installed, with signup recorded as a key event (`gtm.tracking.signupEvent`).
7. An author page exists for each writer.

Account sign-ups and verification are done by the user.

## Each article

- [ ] Loads without JavaScript, on a phone, with the table scrolling and not the page
- [ ] Own title, description, canonical address and social image
- [ ] Article schema with headline, author, dates and image, matching what's on the page
- [ ] Two to four links out to related pages, and two older pages now link to it
- [ ] In the sitemap
- [ ] Tracked links work and are disclosed
- [ ] `getfound page-check <url>` passes the fetched gate on the public address

## How to publish

- **Site in GitHub (Next.js, Vercel and similar; `gtm.publishing.repo`):** add the article as a file on a new branch (`gtm.publishing.branchPrefix`), open a pull request with a preview link, and let the user merge.
- **CMS with a connector (`gtm.publishing.cms`):** create a draft, never publish straight away.
- **Anything else:** give a clean HTML or Markdown file with images, plus paste steps.

## Within the hour

Open the live address and view the source. Request indexing in Search Console. Send it through IndexNow if the site supports it, which tells Bing and others. Post the short version where the buyer is. Set `getfound desk status <id> published --url <live url>` and log the `articles` row.

## Check back

| When | Look for |
| --- | --- |
| Day 3 | Crawled? |
| Day 14 | Indexed? If not, look for thin content, duplicates or no internal links |
| Day 28 | First impressions and queries. Hand over to gtm-search-performance; check the tagged prompts on the AEO dashboard |

Asking Google repeatedly doesn't speed it up.
