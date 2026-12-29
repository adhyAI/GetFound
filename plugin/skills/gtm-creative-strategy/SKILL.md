---
name: gtm-creative-strategy
description: Turns research into positioning, original campaign ideas and on-brand design direction. Use when the user asks for "campaign ideas", "a creative angle", "make it innovative", "positioning", "hooks", "how do we portray this product", "brand guidelines for this campaign", or wants content that feels true to the company.
---

# Creative strategy

Find a different way to show the truth about the product. Be surprising in the idea and plain in the words.

## 1. Learn the brand before changing anything

From the company's site, posts and product, write a half-page brand card:

- Mission in its own terms, and what it clearly cares about
- Three words for its voice, and three it would never use (record these in `gtm.neverSay`)
- Colours, type, image style, motion
- What would make the founder proud, and what would make them wince

Every idea must pass the **founder test**: would they repost it without asking for changes? Use supplied logo files. Never redraw a logo.

Say who is speaking:

| Speaker | Sounds like | Use for |
| --- | --- | --- |
| **The founder or user, as a person** | "I built this because", "I tried this, here's what happened" | LinkedIn, Reddit, video to camera |
| **The company, as a brand** | "Here's how we compared the options" | Blog, newsletter, comparison pages, docs |
| **A partner or affiliate** | Their own voice, with the relationship disclosed (`gtm.disclosure`) | Co-branded posts, reviews |

## 2. Positioning, in order

1. What would they use if this didn't exist?
2. What can only this product do, compared with that?
3. So what: what does it change in their week?
4. Who cares about that most?
5. Which category makes that obvious? (This is `category:` in the config; AI answers are measured against it.)

Write one sentence: *For [who] who [situation], [product] is the [category] that [change], unlike [alternative], which [limit].*

For an AI-native product, check the position against what answer engines already say (`aeo_summary` → sentiment themes, `getfound competitors`). If AI frames the category differently from you, decide whether to adopt the buyers' words or to teach new ones; the first is cheaper.

## 3. Match the message to what they know

| They are... | Lead with |
| --- | --- |
| Unaware of the problem | A moment they recognize |
| Aware of the problem | The cost of leaving it |
| Comparing solutions | A fair comparison |
| Aware of the product | Proof and a demo |
| Ready | The offer, and how to start |

## 4. Generate ideas

Start with gtm-scene-finder when the product serves several trades or roles.

Make at least 15, then keep three. Use several of these starting points:

- **Make the invisible visible:** show the hidden work, delay or cost happening
- **Demonstrate, don't describe:** one task, start to finish, in real time
- **Turn the weakness around:** say what it doesn't do, and for whom that's right
- **Borrow a world:** tell it through a format the audience knows from elsewhere, such as a recipe, a match report or a museum label
- **Useful on its own:** a calculator, template or checklist worth keeping without the product
- **The customer's words:** build the headline from a phrase found in reviews
- **Local truth:** a detail only this industry or country would notice
- **Opposite day:** what does every competitor do? Do the reverse, for a reason

Score each 1 to 5: true to the product, true to the brand, clear in two seconds without sound, not seen from competitors or on the company's own channel, cheap to test. Drop any idea scoring under 3 on truth or clarity, however clever. Decoration that hides the product fails.

## 5. Hooks

Write ten for each chosen idea. Each must make sense alone, name something real and avoid hype. Read them aloud. Keep two that differ in idea, not only in wording.

## Deliver

Brand card, positioning sentence, three ideas with two hooks each, a visual direction for each, and one idea you'd argue for with the reason. Look at finished designs as pictures before showing them. Save the brand card to `docs/brand-card.md` (or where the project keeps docs) and log the positioning as a `products` row field `position`.
