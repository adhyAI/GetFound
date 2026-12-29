---
name: gtm-site-studio
description: Designs sites and landing pages that a demanding audience respects, starting from real research into current sites. Use when the user asks to "design a site", "redesign this page", "make it look better", "look at YC companies for design", "landing page for this campaign", or "attract the right people to this page".
---

# Site studio

Attract the right person by giving them something only they would want, then make it beautiful.

## 1. Look before drawing

Open at least eight current sites in a browser and take screenshots: the user's named references first, then companies from the current YC top list, then sites this page's audience already admires. Reading about them is not enough. Write one line for each: what is on the first screen, and what someone would recognize it by. Notes from past research are in `references/patterns.md`. Add to them with the date.

Learn the principle and never copy a layout, illustration, mascot or phrase.

## 2. Decide the magnet

Finish this sentence: "A good [role] would send this page to a colleague because ___." A headline is not an answer. Good answers are things to use: working code, a game that argues a point, a calculator, a template, a teardown. Put it on the first screen, already working.

The magnet is also the filter. The wrong visitor should lose interest quickly.

## 3. Give it a world

One place, material or object from the audience's life, carried through color, type and texture. Two pages for two audiences should never share a palette or a layout. All of them share the brand's family marks: take colours, type and the marks from the brand card (gtm-creative-strategy) or the company's own site; never redraw a logo.

## 4. Build

- Real content first. Test all code shown on the page.
- One typeface with character for headings, one quiet one for reading.
- Sample data, invented people and advertising relationships are labelled.
- Phone, tablet and desktop. Keyboard use, visible focus and reduced motion.
- Landing-page rule from gtm-funnel-outreach: repeat the promise from the post in the headline, show the product, one proof point, one form with as few fields as possible, one button, fast, no false countdowns or pre-ticked boxes.
- Make it citable: the answer in the first sentence, headings that say what the section answers, real dates, named sources. Run `getfound page-check <url>` on the live page afterwards.

## 5. Judge it hard

Look at screenshots and answer: Would I know this site with the logo removed? Is the first screen useful before any scrolling? What is the most ordinary part? Fix that part. Show the user one or two finished pages before making more, and ask what they'd change. Run gtm-publish-check before it goes live and `getfound audit <site>` after.
