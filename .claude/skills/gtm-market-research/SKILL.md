---
name: gtm-market-research
description: Researches a product and its market and diagnoses what is holding back growth. Use when the user asks to "research this product", "do market research", "who are the competitors", "what gap does this solve", "is this worth promoting", "why isn't X growing", or before any campaign for a new product.
---

# Market research

Produce a diagnosis someone can act on, not a pile of facts. Open sources rather than relying on search snippets, and link every fact. Start from `getfound.config.yaml` (category, brand, competitors) and the growth log.

## 1. Product teardown

Open the website, pricing, help centre, changelog and a demo or screenshots. Record:

- What it does in one plain sentence, and the job the buyer hires it for
- What the user does today instead, including spreadsheets and doing nothing
- Real price, limits, and what is marked "coming soon"
- **Contradictions** between pages, such as a homepage that says free and a pricing page that doesn't. These cause refunds and lost trust.
- Company mission and how it talks: words it uses, words it avoids, colours, type and tone

Try the product when a trial exists and the user agrees. First-hand detail beats any claim.

## 2. Voice of the customer

If a gap report exists (`.getfound/reports/gaps-<host>-<date>.md`, or `gtm_gaps_read`), start there: the `gtm_evidence` table holds every complaint collected so far with its source, date, rival and link (`sqlite3 .getfound/getfound.db "select source, posted_at, rival, substr(text,1,120), url from gtm_evidence order by posted_at desc"`), and the report's clusters are already grouped by theme with counts. Otherwise run `getfound gaps <url>` first (`gtm-gap-finder`); reading by hand is the fallback. Then read reviews on G2, Capterra, app stores and Trustpilot, plus forum threads and support questions, for this product and two rivals, for what the collectors could not reach. Collect:

- The exact words people use for the problem
- What finally made them switch
- What nearly stopped them
- Complaints that repeat

Quote short phrases only and link them. Group by theme with a count, so one loud review isn't mistaken for a pattern. If AEO data exists (`aeo_summary` sentiment themes, `aeo_raw_runs` type sentiment), add what AI answers say the pros and cons are: that is what buyers now hear first.

## 3. Market conditions

- Size the reachable market from the bottom up: number of matching businesses × likely price. Show the working. Smaller and defensible beats big and vague.
- Changes in the next 12 months: laws, deadlines, platform changes, seasons, budgets
- Where the buyers are, their language, and the rules on contacting them

## 4. Competitors

Compare up to five, and always include "do nothing". For each: who they serve, main promise, price, how they get customers, weakest point. With AEO data, add who AI names instead of us (`getfound competitors`). Then name:

- What everyone says, so avoid saying it
- What nobody says but customers care about
- Who nobody is serving well. Pass this to gtm-icp.

Competitors are a decision: update `competitors:` in the config with the four to six real rivals, then `getfound reanalyze`.

## 5. Diagnose the constraint

Pick ONE. Use evidence, and say how sure you are.

| Constraint | Signs | What to do |
| --- | --- | --- |
| Awareness | Few searches or mentions, AI never names us, but users like it | Reach the right niche, get cited, creators |
| Understanding | People know it but ask "what is it for?" | Show one use at a time, demos, templates |
| Trust | Traffic but few signups, few reviews | Customer stories, proof, honest comparisons |
| Friction | Signups that never start | Simplify the first step, onboarding emails |
| Fit | Users leave, reviews mention missing basics | Change the audience, or don't promote it |

## Deliver

One page: the product in a sentence, the constraint and evidence, three facts that surprised you, the gap in the market, claims to avoid, and what you couldn't find out. Log the product row: `getfound log add products --set product=... --set constraint=... --set next_step=...` and the claims to avoid as a lesson (`kind=rule`).
