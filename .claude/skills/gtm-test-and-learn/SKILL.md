---
name: gtm-test-and-learn
description: Designs marketing tests, reads results honestly with `getfound ab`, and turns them into lessons in the growth log that the other skills reuse. Use when the user asks for an "A/B test", "test this hypothesis", "which version won", "here are the numbers", "weekly review", "what did we learn", or "improve our results".
---

# Test and learn

Learn as fast as possible without fooling ourselves.

## 1. Write the bet first

> We believe **[audience]** will **[action]** when they see **[idea]**, because **[evidence]**. We'll know by **[one number]** reaching **[target]** by **[date]**. If not, we will **[decision]**.

No bet, no test. If the result wouldn't change what we do, skip it.

## 2. Test the biggest unknown first

Audience, then angle, then offer, then hook, then format, then details. Change one thing at a time.

| Speed | Test | Good for |
| --- | --- | --- |
| Same day | Show five target buyers and ask what it's for | Clarity |
| 2 to 3 days | Two hooks to a randomly split email list, or a small ad | Hooks |
| 1 week | One page with one offer | Demand |
| 2 to 4 weeks | Five or more posts per angle | Angles |
| 2 to 4 weeks | One page shipped for a tagged set of prompts | AI visibility (`/aeo weekly`) |

Two normal posts on different days are not an A/B test. The day, the audience and the algorithm all differ. Call that a comparison.

## 3. Read the result

```
getfound ab size 0.02 0.03                       # people needed per version
getfound ab read 1200 24 1180 41 --log "<bet>"   # visitors and conversions of A, then B; --log records it
```
(or `gtm_ab_size`, `gtm_ab_read`)

Then label it:

- **Proven:** the tool says the difference is unlikely to be chance, and the sample was planned in advance
- **Hint:** points one way with too little data. Repeat it
- **No difference:** keep the simpler version and test something bigger

Don't stop a test early because it looks good. Always read conversions, not only views. Check that a win at one stage didn't hurt the next. For AI visibility, a move is real only if it holds on the next reading, shows on more than one engine and exceeds normal daily movement (`aeo_diagnose`).

## 4. Store it

The `tests` row holds the bet, both versions, counts and verdict. Write the lesson so another product can use it:

```
getfound log add lessons --set kind=hint --set "text=Bookkeepers replied to a question with no link more than to a video post" --set audience=bookkeepers --set channel=linkedin --set "evidence=5 posts each, January 2027"
```

Before starting new work, read `getfound lessons` for that audience, channel or angle. Raise a lesson from hint to rule only after it holds twice (add a new row with `kind=rule`; never edit history). Retire one that stops working (`kind=retired`).

## 5. Weekly review

1. Biggest drop in the funnel
2. What won, and how sure we are
3. What to stop
4. The next bet
5. Which skill should change because of this

Pair it with `/aeo weekly` for the AI-visibility side.

## 6. Improve the skills

When a lesson holds twice, propose a small, exact edit to the skill it affects and show it to the user. Never change a skill on one result.
