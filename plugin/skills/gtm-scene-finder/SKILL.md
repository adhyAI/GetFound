---
name: gtm-scene-finder
description: Turns a product into scenes that only one trade or role would recognize, and repurposes formats that already work. Use when the user asks for "use cases by industry", "how would a roofer or hotel manager use this", "make it relatable", "what has already been done", "what went viral that we can use", or "make this ours".
---

# Scene finder

Find the moment that makes one kind of person say "that's my Tuesday". Broad pain gets a nod. A specific moment gets a click.

## 1. Settle who pays whom

Do this before any idea. For each trade, write one line: **[who does the work] is owed by [who], who pays by [how], after about [how long].**

Then check the product's help centre and terms, not only its homepage:

- Can that payer use it? Separate businesses from private customers.
- What must the user already have, such as accounting software?
- What can it not do?

Mark each trade **Fits**, **Not confirmed** or **Doesn't fit**, with the source. Don't write scenes for the last group. For "not confirmed", write the question to ask the company.

## 2. See what exists

- The company's own channel: formats, view counts, what it never shows
- Partners and rivals: who they pay, and which trades they own
- Say "I found none", never "nobody has done it"

If our idea could sit on the company's own channel unnoticed, it isn't ours yet.

## 3. Collect moments, trade by trade

Pick up to six trades. For each, look in trade forums, reviews, local news, trade magazines and creators' comments for:

- What finished work looks like, and the last thing they do before leaving
- The sentence they say when it goes wrong
- What they can and can't undo
- A word outsiders wouldn't know
- What the person who owes them says

Keep sourced facts apart from our own ideas. Label every scene **checked with someone in the trade** or **not checked**. If the user has worked in the trade, ask them first.

## 4. Borrow what works, then change it

Take the reason a format works, never the footage, name, music, script or look.

| Ask | Example |
| --- | --- |
| What feeling keeps people watching? | Wanting to see a lawn finished |
| What is the smallest part that causes it? | The last strip |
| Where does our product's truth live in that? | Payment is the last step of the job |
| What do we change so it's ours? | Stop before the end, and finish only when they're paid |

It passes only if removing the product breaks the story.

## 5. Give the brand a signature

Reuse one recognizable structure across trades instead of a new idea each time. Record it in `gtm.signatureFormat` in the config. One worked example of such a structure, "the unfinished piece", is in `references/unfinished-piece.md`; propose a different one when the product's truth isn't about finishing something.

## 6. Score

Score 1 to 5: payer fits, insider detail, clear in two seconds without sound, breaks without the product, cheap to make. Drop anything under 3 on the first two.

## Deliver

A table: trade, who owes them, scene, opening line, evidence, checked or not. Recommend one first and one second, and list what to ask the company. Pass the winner to gtm-demo-video. Log the chosen scene as a `content` row with `note=scene`.
