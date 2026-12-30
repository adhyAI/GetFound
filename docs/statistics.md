# How GetFound reports uncertainty

Every visibility number in GetFound comes with an interval, a prompt count and a minimum detectable effect. This page gives the formulas; `src/metrics/stats.ts` implements them and `test/stats.test.ts` pins them to seeded fixtures.

## The unit is the prompt

A prompt is asked once per engine per day. The answers to the same prompt on consecutive days are strongly correlated: the engine has seen the same query, retrieves from the same pages, and usually names the same brands. Treating every stored answer as an independent observation would make 7 days × 60 prompts look like 420 independent draws, and the resulting interval would be several times too narrow.

So for every metric and engine:

1. **Per-prompt value.** For visibility, `v_p` = share of that prompt's qualifying answers in the window that name us. A qualifying answer names at least one tracked brand (Profound's rule: answers naming nobody are excluded from both numerator and denominator).
2. **Per-engine estimate.** `V_e` = mean of `v_p` over the prompts that have at least one qualifying answer on engine `e`.
3. **Across engines.** `V` = equal-weight mean of `V_e` over the engines with data (Profound's rule; pooling before dividing is wrong because engines answer different numbers of prompts).

`V` differs slightly from the classic pooled-per-engine visibility that `compute.ts` still prints as the point estimate when prompts have unequal numbers of qualifying answers. Both are shown; the interval belongs to the prompt-unit estimate.

## The interval: bootstrap over days

Days are the thing we can resample without breaking the correlation inside a prompt's daily series, because every prompt is asked every day.

```
D = distinct days in the window
repeat 1,000 times:
    draw D days with replacement
    take every observation from the drawn days (duplicates included)
    recompute V (steps 1–3 above) on that sample
interval = 2.5th and 97.5th percentiles of the 1,000 values, clipped to [0, 1]
```

The same drawn days apply to every engine in a draw, so the cross-engine mean is bootstrapped jointly. The random generator is seeded (mulberry32, seed 20261229) so the interval is reproducible and the fixtures can pin exact values.

With one day of data there is nothing to resample: the estimate prints with its prompt count and "1 day", no interval.

## Minimum detectable effect

The noise estimate is the day-over-day change of each prompt's own daily value, pooled over prompts and engines:

```
for each (engine, prompt): series s_1 … s_D of daily values
changes c = s_{d+1} − s_d
sd_noise = sd(all changes) / √2        (a change is the difference of two noisy values)
MDE = 1.96 · sd_noise / √(number of prompts)
```

MDE is the smallest change in visibility that the test below would call real at the current number of prompts. "Within noise" always comes with this number, so the reader knows what move would count.

## Is a move real? (diagnose)

For each engine, compare the two windows with a **paired t-test on per-prompt means**: for every prompt present in both windows, `d_p = v_p(after) − v_p(before)`; `t = mean(d) / (sd(d) / √n)`, two-sided p-value from Student's t with `n − 1` degrees of freedom. An engine is significant at `p < 0.05` with at least 5 prompts.

The overall verdict is **real** only when all three hold:

1. the overall move exceeds the 3-point minimum effect (the pre-existing `moved` threshold, now applied after the test),
2. at least two engines are significant (the pre-existing "shows on more than one engine" rule),
3. the move is in the same direction on those engines.

Otherwise the verdict is "within noise" with the reason and the MDE. Interval overlap is not used as a test.

## Small samples

| Situation | What prints |
|---|---|
| no qualifying answers | `— (no data)` |
| fewer than 5 prompts | the estimate and interval plus "too few prompts" |
| one engine with data | the engine's own interval plus "1 engine" |
| one day of data | estimate, prompt count, "1 day", no interval |
| any configured engine with data under 7 days | "No baseline yet" on every surface |

## Share of voice

Share of voice keeps Profound's definition as the point estimate (our mentions ÷ all brand mentions, each brand once per answer, per engine then averaged). The interval shown beside it is indicative: it treats our share of the distinct brands in each answer with a mention as the per-answer value and applies the same prompt-unit bootstrap.

## What is not here (yet)

Control prompts, which would separate a category-wide shift from a change in our own standing, are deferred (see TODOS.md). Until then a shift that moves every brand together will look like a change on our line too; the competitor table is the place to check.
