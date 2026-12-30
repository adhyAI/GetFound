---
name: gtm-icp
description: Finds a product's ideal customers, including ones the company is overlooking, and builds personas from evidence. Use when the user asks for an "ICP", "ideal customer profile", "user persona", "who should we target", "which customers are they missing", "new audience for X", or "what questions do buyers ask".
---

# ICP finder

Find who to sell to, who the company is missing, and where to reach them. The result feeds `personas:` in `getfound.config.yaml` (max 3; motivations and pain points carry the most weight) and the question map.

## 1. Who the company targets now

Read its solution pages, case studies, ads, job posts, integrations and pricing. List the industries, sizes and roles it names. Separate who it **says** it serves from who its reviews and case studies show **actually** using it. The difference is a clue.

## 2. Look for missed customers

Start from the gap report when one exists (`.getfound/reports/gaps-<host>-<date>.md`, or `gtm_gaps_read`; `getfound gaps <url>` makes one, see `gtm-gap-finder`): each ranked gap already names who has the problem, the rivals they blame and the linked quotes, and the "not found" line says which customer the evidence did not show. Use the searches below to fill what the report did not cover. Run each search below. A missed customer has the same painful job but isn't named on the site.

1. **Same job, other industry.** Who else does this exact task every week?
2. **Outliers in reviews.** Which happy reviewers don't match the target?
3. **The adviser.** Who tells many buyers what to use: accountants, consultants, agencies, IT providers?
4. **Rivals' unhappy customers.** Too small, too big or priced out?
5. **New trigger.** Who has this problem only since a recent law, tool or hiring change?
6. **Language or region.** Supported by the product but ignored by its marketing?
7. **Next to the user.** Who receives the output, and has the same problem?
8. **Who pays.** Does their money come from businesses or from private customers, and can the product collect from that payer? Check the help centre and terms.

"Small business" is not an ICP. Name the trade, the size, who owes them and what software they already use. Then use gtm-scene-finder for the moments.

## 3. Score them

Score 1 to 5 and link evidence for each. No evidence means a score of 1.

| Factor | Weight |
| --- | --- |
| Pain: how often and how costly | 25% |
| Fit: the product does the job today | 25% |
| Reach: we can find them and may contact them | 20% |
| Conversion: they can decide and pay quickly | 15% |
| Payout: they meet the deal's rules (or, for an owner, their revenue is worth the sale) | 15% |

Pick one main ICP and one overlooked ICP. Label the overlooked one a **hypothesis** and name the cheapest test: five conversations, one post in their community, or one small ad.

## 4. Persona from evidence

Keep each persona to half a page:

- Role, company size, tools already in use
- The moment the problem hurts, in their words
- What they try first, and why it fails
- What they need to believe before they click
- What would embarrass them if it went wrong
- Who else must agree
- **Where they already spend time**, with proof, such as a named community, newsletter, creator or event
- When they are open to a message: time, season, trigger

Do not invent a name, photo or life story. Avoid personal traits such as religion, health or ethnicity.

Write the persona into `personas:` in the config as one `description` paragraph in the first person (it is injected before prompts when AI visibility is measured per persona).

## 5. Question map

List 30 to 50 questions they ask before buying, taken from search suggestions, forums, reviews and AI assistants. Sort by stage: noticing the problem, comparing options, about to buy, getting started. Pass this list to gtm-question-map, which checks demand and ranks it, and to gtm-campaign. The commercial ones also become discovery prompts for `getfound prompts add`.

## Deliver

Main ICP, overlooked ICP with its test, who to exclude, and the question map. Log them (`getfound log add products` with `customers=`), update the config, and `getfound snapshot --note "personas from ICP work"`.
