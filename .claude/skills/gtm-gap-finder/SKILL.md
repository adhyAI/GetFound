---
name: gtm-gap-finder
description: Finds the gap in the market a product can start with, from public evidence of pain (forums, Q&A sites, GitHub issues, app-store and review-site complaints, search suggestions) clustered into problems in buyers' words and matched to what the product does. Use when the user asks "where should we start", "which gap can we fill", "who has the problem we solve", "find the ICP for us", "what are people complaining about", or before writing personas by hand.
---

# Gap finder

Picking an ideal customer is the hardest step for someone who has just shipped a product. The public web already holds the evidence: complaints, "is there a tool that…" threads, one-star reviews of rivals, GitHub issues nobody closes, app-store reviews, autocomplete. This skill starts from that evidence, not from a guess. Code collects, de-duplicates and scores; Claude names the clusters and judges fit; the person decides.

## 1. Run it

```
getfound gaps <url>                       # product card from the site → evidence → clusters → ranked gaps → report
getfound gaps <url> --sources hn,stackexchange,suggest --no-chrome   # keyless sources only, fastest
getfound gaps <url> --sources g2,trustpilot --max 30                  # review sites through the GetFound Chrome profile
```

Sources: `hn` (Algolia), `stackexchange`, `github` (issues on rival repos; `GITHUB_TOKEN` raises the limit), `reddit` (public JSON; often rate-limited, then read through Chrome), `appstore` (rivals' app ids from `gtm.gaps.rivalApps`), `suggest` (Google autocomplete, capped at 40), and through Chrome `g2`, `capterra`, `trustpilot`, `producthunt`. Review sites need a `getfound.config.yaml` (the Chrome profile settings and the competitor list live there) and are read one tab at a time at human pace. Tell the user the budget line the command prints (requests, Chrome pages, minutes) before it runs. The MCP tool `gtm_gaps` does the same without Chrome; `gtm_gaps_read` returns the last saved report.

The report lands in `.getfound/reports/gaps-<host>-<date>.md` (and `.json`). Evidence is stored in the `gtm_evidence` table when a config exists, so re-runs grow the corpus and nothing is counted twice.

## 2. Read it honestly

- **Sources table first.** `blocked`, `selector_miss` and `error` rows mean that source said nothing; say so. Spread is computed over sources that returned `ok`, so a blocked source cannot punish a gap, but it does narrow what was seen.
- **Ranked gaps** have five or more items. **Thin** clusters are shown, never ranked; treat them as leads, not findings.
- **Every quote is linked.** Open three before trusting a cluster. A cluster whose quotes read like praise, or like a different product category sharing a keyword, is noise: say so and move to the next.
- **Score parts** (evidence, spread, recency, rivals blamed, fit) are printed so the user can disagree with one part. Fit is judged only from the product card, and the card line it relies on is quoted; "coming soon" features count as limits.
- **"Not found"** names the evidence that would have changed the picture. Read it aloud: it is usually the first customer conversation to have.

## 3. Present the start-with gap

One screen, in this order:

1. The problem in buyers' words (the cluster label) and who has it.
2. Three linked quotes, the newest first.
3. Rivals blamed, with counts, and what the product does about it (the fit line).
4. What was not found.
5. The cheapest test: one post where those people already talk, or five conversations. **A gap is a hypothesis until five conversations or one post confirm it.** Say that sentence.

Then offer the second-ranked gap in two lines, in case the user knows something the evidence does not. The user has context the evidence lacks: pricing, roadmap, who already pays. Their call.

## 4. Apply it (only after the user says which gap)

```
getfound gaps <url> --apply            # uses today's saved report; asks yes/no per item
getfound gaps <url> --apply --gap 2    # a different gap from the report
```

It proposes up to two first-person personas (the person with the problem; the one already paying the blamed rival), one or two topics (the job; switching from the top rival), and five to ten discovery and competitor prompts that pass `getfound prompts validate`. Every item is marked `hypothesis from gaps <date>`. The command asks per item at the keyboard; `--yes` is for scripts. On yes it writes `getfound.config.yaml`, snapshots it into `config_versions`, upserts the prompts and logs a `products` row with `customers=` the cluster's "who" and `next_step=` the cheapest test. The MCP tool cannot apply: that is the person's hand on the config, like desk approval.

After applying: `getfound prompts validate`, `getfound reanalyze` if topics changed, then the daily runs measure whether AI answers name the product for that gap's prompts.

## 5. Hand over

- `gtm-icp` step 2 starts from this report instead of hand-reading reviews; `gtm-market-research` section 2 reads `gtm_evidence` for the voice of the customer.
- `gtm-question-map` takes the cluster label and the "who" as its first topic.
- Log the decision: `getfound log add products --set product=… --set customers="<who>" --set constraint="gap: <label>" --set next_step="<cheapest test>"` (done for you by `--apply`).

## Rules

Never invent a quote, a count or a reviewer; every number in the report comes from stored evidence and every quote carries its link. Never apply without the user's yes per item. Praise is not a problem. A gap with one source is a lead. Unknown stays unknown.
