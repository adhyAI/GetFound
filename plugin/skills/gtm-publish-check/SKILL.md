---
name: gtm-publish-check
description: Final check before any post, email, ad, page, message or video goes out — law where the reader is, disclosure, claims, brand, decency and platform rules. Use when the user says "check this before I post", "is this legal", "can I send this", "ready to publish", or whenever content is about to be published or sent.
---

# Publish check

Give a clear verdict: **Ready**, **Fix first** or **Don't publish**. Quote each problem and write the fixed version.

## 1. Law, where the reader is

Identify the reader's country (`gtm.markets`), not the sender's. Look up the current rule from an official or legal source if the last check is over 90 days old. Starting points are in `references/rules-by-country.md`.

Say plainly that this is general information, not legal advice. Suggest a lawyer for the first campaign in a new country, and for health, finance, children or legal products.

## 2. Disclosure

- Paid, affiliate or gifted relationships (`gtm.relationship`, `gtm.disclosure`) are stated clearly, at the start, in the reader's language
- In video, disclosure is on screen as well as in the caption
- "Independent", "unbiased" and "nobody paid" appear only where they are true for every company on the page
- Affiliate links carry rel="sponsored"
- AI-made voices, people or scenes that could be taken as real are labelled

## 3. Claims

- Each claim has a source in the claims list, still true today
- Price, trial and limits match the pricing page, not only the homepage
- "Coming soon" features aren't sold as live
- Mock-ups and sample data are labelled
- The product can serve the person shown: right payer, country, size and software
- No invented customers, quotes, reviews, ratings or urgency
- For an AI product: no accuracy, safety or compliance claim without the test or certificate behind it

## 4. Decency and respect

Stop anything with vulgarity, sexual content, slurs, stereotypes, shaming, cruelty, or fear used as pressure. Check slang, gestures, colours and names in the reader's culture. Don't use tragedies as hooks. Don't target people by health, religion, ethnicity or money trouble.

## 5. Brand and rights

- Passes the founder test from gtm-creative-strategy; uses none of `gtm.neverSay`
- The company's terms or partner agreement allow us to use its name, logo and screens. Many forbid it without permission
- Logo, music, images and fonts are supplied, licensed or original
- No recognizable person or character without permission
- Doesn't look as though a third party sent it, unless they agreed

## 6. Platform and programme rules

Check the affiliate programme's banned methods, such as brand-name ads, coupon sites or email. Check each platform's promotion and automation rules, and each Reddit community's own rules.

## 7. Approval

Articles from the editorial desk need status `approved`, set by the owner (`getfound desk approve`). If they edited the text, check the edited version.

## 8. Does it work?

Clear without sound, readable on a phone, captions correct, links and tracking tested (`getfound link` codes present), unsubscribe works, language checked by a native speaker or marked as not checked. For articles, `getfound article check` passes.

## Record

Log the verdict and date (`content` row field `check=ready|fix|no`). Show the final text, audience and time, and get the user's yes before sending.
