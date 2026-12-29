---
name: gtm-campaign
description: Turns a researched product into a full campaign playbook and daily, ready-to-post content for LinkedIn, email, blog, YouTube, Instagram and Reddit, each version with its own tracked link. Use when the user says "make a campaign for X", "today's content for X", "write posts for X", "content calendar", or "campaign playbook".
---

# Campaign engine

Turn research into content that is ready to post, in the buyer's language, with every link traceable.

## Modes

- **New campaign:** needs a diagnosis, an ICP and a chosen idea. If any is missing, run gtm-market-research, gtm-icp or gtm-creative-strategy first.
- **Daily** ("today's content for X"): open the playbook and the growth log (`getfound log list content --limit 20`, `getfound lessons`), take today's row, apply the latest lessons, and write it for each channel.

State an assumption and go on. Ask at most one question, and only when the answer changes the work.

## 1. Write in the buyer's language

Use the market's language, whatever language the user is chatting in. Check formal or informal address, currency, date format, posting time and public holidays. If the user can't read it, add a short translation and advise a native-speaker check.

## 2. Angles

Turn the chosen ideas into four angles to test. Give each a three-letter code, one hook, one second hook and one video idea. Look for a timely hook within 90 days, such as a law, deadline or season. The angle code goes into every tracked link.

## 3. One core piece, adapted

| Channel | Shape |
| --- | --- |
| LinkedIn post | First line works alone. One idea. Ends in a real question or one link, not both |
| LinkedIn carousel | One point per page, six to eight pages, last page is the action |
| Reel, Short | 10 to 30 s, vertical, captions, hook in two seconds |
| YouTube | Title is the search. Show the result early |
| Blog | Answers one question. Follow gtm-article-writer |
| Newsletter, email | One idea, one link, two subject lines |
| Reddit, forums | A full, useful answer with no link needed. Disclose any relationship. Follow that community's rules |

Never paste the same text everywhere. Vary the shape from day to day: teach, show, ask, compare, admit a limit, share a result.

## 4. Calendar

Two weeks at a time, on the buyer's working days. Each row has a date, core piece, channel versions, outreach, tracking code and the one number to watch. Leave Friday for review. Keep it to what one person can do in 45 minutes a day.

## 5. Links

Every version gets its own code: `getfound link <page> --angle ABC --format post --variant a --source linkedin [--log "<piece>"]` (or the `gtm_tracked_link` tool). The partner link, if any, carries the same code as sub-id. See gtm-funnel-outreach for the link rule.

## Deliver

**New campaign:** one editable document (`docs/campaign-<product>.md`) with the plan in short, buyers, contact routes and deal terms, angles, ready content, calendar, tests, and claims to confirm. Make the first video with gtm-demo-video.

**Daily:** each channel's text, its link, its code and the number to watch.

Run gtm-publish-check on everything. Log each piece (`content` tab) as it goes out. End with one next step.
