---
name: aeo-diagnose
description: Diagnose an AI-visibility drop (or jump) with GetFound's six-question method — platforms, topics, prompts, citations, scope, root cause → action. Use when the user says "visibility dropped", "why did we fall in ChatGPT", "what changed".
---

# Diagnose a visibility change

Run `getfound diagnose --window 7` (or MCP `aeo_diagnose`). The output follows Profound University's six questions:

1. **Which platforms moved?** Set the platform before reading anything else.
2. **Which topics fell furthest?** Open the largest drop.
3. **Which prompts inside those topics changed?** Look for prompts that flipped on specific engines.
4. **What changed in the citations?** Which domains gained/lost citations per run; did owned citation share move?
5. **One platform or all?** One engine → likely a model/retrieval change on that engine (check for a model release; annotate the date). All engines → our content or the citation supply changed (a cited page went stale, a competitor published, a listicle changed).
6. **Root cause → one action**: create owned content · improve existing content · pursue earned media · accept a structural limit and reallocate.

## Name the problem before proposing work

Read the discovery answers (are we recommended when nobody names us?) against the validation answers (`aeo_raw_runs` with `promptType: validation`: does the engine know what we do when asked?):

| Recommended when nobody names us? | Knows what we do when asked? | Problem | Fix |
|---|---|---|---|
| No | No | **They don't know us** | Our own pages: publish, state it plainly, make it readable (`getfound page-check`) |
| No | Yes | **They don't trust it yet** | Other people's pages: reviews, lists, partners, press (gtm-link-earner) |
| Yes | No | Unstable | Find the source before building on it |
| Yes | Yes | Working | Keep it fresh and leave it alone |

A wrong fact in an accuracy answer (price, name, certification, integration) skips this table: trace the cited page repeating it and fix that first, because a buyer may be acting on it today.

**Broad or specific gap.** Compare a plain category prompt with a detailed buyer prompt (persona runs): absent in both → being known at all, start with a narrow topic we can own; broad yes, specific no → pages that name the industry, size, rule or integration; broad no, specific yes → mentions elsewhere so the wider category learns us.

**Off-page order** when the fix is other people's pages: 1) pages that already mention us and are wrong or old, 2) pages the answers already cite that leave us out (`getfound citations` is the to-do list), 3) new sources. Choose from the citation table, not from instinct.

Rules:
- First check `significant`: if the move is within normal daily movement, say so and do not recommend action.
- A diagnosis is "not 'we dropped'": it names the prompts, the platforms, the citation change and the action.
- Content impact usually shows 2–4 weeks after publishing, so compare against the right window.
- Hand the prompts and competitor pages to `/aeo weekly` for briefs.
