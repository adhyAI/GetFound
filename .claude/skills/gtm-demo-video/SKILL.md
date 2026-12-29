---
name: gtm-demo-video
description: Makes short, on-brand product demo videos with voice, captions and mock screens, in vertical and widescreen, from one brief file and code (no video generator). Use when the user asks to "make a video", "product demo", "30-second spot", "reel", "YouTube short", "sponsor-style ad", "launch video", or wants a video in another language.
---

# Demo video

Show the product doing one job so clearly that it works with the sound off.

## 1. Choose the format

| Format | Length | Best for |
| --- | --- | --- |
| **Sponsor spot** | 25 to 30 s | Explaining the product once, like a podcast ad |
| **One question, one answer** | 8 to 12 s | Testing hooks. No voice needed |
| **Real-time task** | 15 to 40 s | Buyers who doubt it's that easy. Use a real recording |
| **Before and after** | 15 to 20 s | A visible mess that becomes tidy |
| **The brand's signature** | 20 to 25 s | One trade, one recurring structure (`gtm.signatureFormat`; example in gtm-scene-finder) |
| **Honest walkthrough** | 60 to 120 s | Buyers comparing options. Show a limit too |
| **Founder or user to camera** | 20 to 45 s | Trust. The user records it, Claude scripts and edits |

Make a different format from the last one unless the test calls for the same.

## 2. Script

About 70 to 80 words for 30 seconds:

1. **0 to 5 s:** the question or moment the buyer knows
2. **5 to 10 s:** how it goes wrong now, with one concrete detail
3. **10 to 20 s:** the product does one task, and things change as the voice names them
4. **20 to 25 s:** who it's for, and one proof point
5. **25 to 30 s:** one action, one address (a tracked link from `getfound link`)

Show the product by second 10. Use words people say aloud. Write in the buyer's language, including every word on screen, prices and dates. Take claims from the claims list only.

### Cue sheet

Before building, write one row per phrase: **words, what the screen shows, what changes on that word.** Then check: what the voice names is on screen within half a second and not much earlier; no empty or unrelated screen for longer than one second; names, amounts and dates match across voice, caption and screen; screens copy the current product's wording and layout (look at its site and newest video on the day, because names change); sample customers fit the trade and aren't copied from the company's own demo. After rendering, look at a still for each row.

### Voice

Make a sampler of the same two lines in four to six voices, and let the user pick two. Match the voice to the buyer, not to the brand owner's taste. Test the voice only after the idea has won. A real person from the trade usually beats a generated voice, so offer to write the script for one.

## 3. Build it

1. Copy `references/example-brief.json` and replace everything in it. It is a made-up product, so don't reuse its colours, story or layout order by habit.
2. Set colours from the product's own site. Set `disclosure` in the buyer's language if there's an affiliate or paid relationship (`gtm.disclosure`).
3. Follow `references/setup.md` for voices (Python, ffmpeg, Chrome).
4. Run `python3 <this skill's folder>/scripts/make_spot.py brief.json out --check` and look at every picture.
5. Fix any warning, crowded screen, weak contrast or repeated sentence.
6. Run it again without `--check`. Allow a few minutes for both shapes.

Scene types: `messages` (people or alerts piling up), `number` (one sourced figure), `app` (product as a chat or feed), `form` (fields, a button press, a result), `cta` (end card). These scenes suit software. When they don't fit the idea, such as a map, chart, calendar or physical product, write a new scene in `scripts/template.html`. Don't force the idea into a chat window.

Use real screenshots or recordings whenever the user can supply them. Keep the "sample data" label on mock-ups.

## 4. Check

- Speech recognition on the voice matches the script, brand name included
- The product, not decoration, fills most of the time
- Understandable without sound, and readable on a phone
- Tell the user you can't judge the voice by ear, and ask them to listen once
- Then run gtm-publish-check
- Every row of the cue sheet matches its still

## When to use a video generator instead

For people, places, food, products in hand or a cinematic look, write the shot list and prompts for a video generator. Give each shot one action, one camera move, the light, and the brand colours. Then edit the clips here with the same voice, captions and end card.
