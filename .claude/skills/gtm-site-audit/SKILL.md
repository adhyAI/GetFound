---
name: gtm-site-audit
description: Audits a website for search and AI answers with `getfound audit`, and lists what to fix first. Use when the user asks to "analyze this website", "audit my site", "why am I not on Google", "is my site indexed", "check SEO", "can AI crawlers read my site", or before writing any article for a new company.
---

# Site audit

Find what stops buyers, search engines and AI crawlers from finding, reading and trusting this site.

## 1. Run the check

```
getfound audit https://example.com              # robots, sitemap, status+canonical of every sitemap URL (≤1000), 60 pages read in depth
getfound audit https://example.com --render     # read the sample through Chrome when pages need JavaScript
getfound audit https://example.com --json       # full report for your own analysis
```

Or the `gtm_site_audit` MCP tool. The report is saved to `.getfound/reports/audit-<host>-<date>.md`. It changes nothing on the site.

Say which counts cover the whole sitemap and which cover the sample. Open two examples of each big problem yourself. The author and date flags are text matches.

## 2. Judge in this order

The report ranks issues by these levels; a level 1 or 2 problem beats everything below it.

| Level | Question | Typical problem |
| --- | --- | --- |
| **1. Reachable** | Do pages load? Are search and AI crawlers allowed? | Dead links in the sitemap, robots.txt blocking OAI-SearchBot or PerplexityBot |
| **2. One address** | Does each page have one official address that matches the live one? | www and non-www mixed, canonical tag pointing to the home page |
| **3. Indexed** | Is it in Google and Bing? | noindex left on, no Search Console, no sitemap sent |
| **4. Readable** | Is the text there without JavaScript? | Empty pages |
| **5. Distinct** | Does each page have its own title, description and purpose? | Same description everywhere, thin pages |
| **6. Useful** | Does it answer something, with proof? | No tables, dates, sources or author |
| **7. Convincing** | Can a visitor tell who it's for and what to do next? | Mixed messages, no next step |

Only Search Console and Bing Webmaster Tools show what is truly indexed. A search for the site's name is a hint, not proof. Never claim a page is missing from Google without that data.

## 3. Read it as a buyer

The report prints the homepage title, description, H1 and first words. From those alone, write: who it's for, what they get, why believe it, what to do next. If two pages give different answers, name them. Pass this to gtm-icp.

## Deliver

- Verdict in one sentence
- The report's table: problem, how many pages, why it matters, exact fix, who does it. Biggest first, ten rows at most
- What is already good, so nobody breaks it
- What couldn't be checked and what access would settle it

Write fixes so a developer or Claude Code can do them without asking. Don't change the site yourself unless asked. Re-run the audit after the fixes and show before and after. Log the verdict as a `products` row field or a `lessons` hint.
