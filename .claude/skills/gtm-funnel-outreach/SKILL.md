---
name: gtm-funnel-outreach
description: Chooses channels, builds the path from first view to tracked signup (`getfound link`), and plans how to reach contacts lawfully. Use when the user asks "where should we publish", "which channel", "funnel", "landing page", "how do I get contacts", "does email work", "outreach plan", "email sequence", "LinkedIn messages", or "track referrals".
---

# Funnel and outreach

## 1. Choose channels by evidence

Go where the persona already spends time (from gtm-icp). Pick **one main channel, one supporting channel and one library** and record them in `gtm.channels`. More than that spreads a small team too thin.

| Channel | Works when | Watch out for |
| --- | --- | --- |
| LinkedIn | B2B, a job title defines the buyer | Personal profile usually beats a company page. No automated messaging |
| Email | People asked for it, or local law allows cold email | Useless without a good list. Law differs by country |
| YouTube | People search "how to" or want to see it work | Slow start, long life |
| Reels, Shorts, TikTok | The problem is visual and widely felt | Views rarely equal buyers in B2B |
| Reddit, forums | The niche has an active community | Read each community's rules. Help first, disclose, rarely link |
| Blog and answer pages | Buyers research and compare, and ask AI | Takes months. Needs indexing. Measure with `/aeo` |
| Partners and advisers | Someone advises many buyers | Slower to start, best quality |
| Events, webinars | Trust matters and price is high | Needs follow-up the same day |
| Post | Cold email is illegal, few high-value targets | Cost per contact |

**Does email work?** For people who asked, usually very well. For strangers, only where legal, only when personal and only in small numbers. If it isn't legal, use partners, posts, events or letters.

## 2. Build the funnel

| Stage | Their thought | Give them | Count |
| --- | --- | --- | --- |
| See | "That's me" | A hook naming their moment | Views by the right people |
| Stop | "Go on" | The product doing one thing | Watched past 3 seconds, or read on |
| Click | "I want that" | One specific promise | Click rate |
| Trust | "Is this real?" | Proof, limits, who's behind it | Time on page, scroll |
| Give email | "Worth it" | A useful free item | Signup rate |
| Refer | "Let me try" | Tracked link with context | Referral clicks |
| Convert | "It works" | Help with the first step | Qualified referrals |

Fix the stage with the biggest drop first.

**Landing page:** repeat the promise from the post in the headline. Show the product. Give one proof point, one form with as few fields as possible, and one button. Make it load fast and work on a phone. Never use false countdowns or pre-ticked boxes. gtm-site-studio builds it.

## 3. Track every referral

Send clicks to a page the user owns, then on through the referral link.

```
getfound link https://yoursite.com/page --angle ABC --format post --variant a --source linkedin --log "cafe cost post"
```

- Page link: `utm_source`, `utm_medium`, `utm_campaign=<product>-<yyyy>-<mm>`, `utm_content=<angle>-<format>-<version>-<mmdd>`
- Partner link: the same code as the sub-id (`gtm.tracking.affiliateParam`, PartnerStack `sid1`). It appears in commission reports. Test it first, because not every programme supports it. Other networks have their own sub-ID field.
- Add "How did you hear about us?" to the form for word of mouth and untagged AI traffic.
- `--log` records the version in the `content` tab so the numbers can be filled in later.

## 4. Get contacts

In this order: people who sign up, people who engage, partners, then a target list. Buy or enrich data only from tools the user is licensed to use for this work. Never scrape, and never use an employer's data.

**Messages:** first line about them, one idea, under 90 words, one easy question. State any paid relationship before sending a link. Follow up at most twice, each time with something new. Stop at once when asked.

**Email series:** deliver, teach, show, offer. Send the next one based on what they did, not only on the date.

Run gtm-publish-check before anything goes out.
