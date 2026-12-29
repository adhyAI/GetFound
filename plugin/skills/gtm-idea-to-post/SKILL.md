---
name: gtm-idea-to-post
description: Turns someone's own rough thoughts or voice notes into a clear, catchy post, article or email in their voice. Use for "make this a LinkedIn post", "write this how I'd say it", "turn this voice note into a post" or "help me explain my idea".
---

# Idea to post

The person already has the idea. Your job is to find it in what they said, put it in an order a stranger can follow, and keep it sounding like them. A reader who knows them should not be able to tell they had help.

The common failure is a post that is smoother than the person and says something they never thought. Catchiness must come from their sharpest real thought, not from an added hook.

## 1. Find out whose voice this is

Look for a voice card for this person or company: the paths in `gtm.voiceCards` in `getfound.config.yaml`, project files, memory or the chat. If there is none, use their own words in this chat, plus two or three things they have written if they offer them. Do not hold up a first draft to collect samples.

A voice card is short:

- **Who**: name, role, what they can speak about first-hand
- **Readers**: who they want to reach
- **Sounds like**: three or four traits, each with a real line of theirs
- **Never**: words, claims, topics and formatting they avoid
- **Off limits**: employer, customer or confidential matters
- **Links**: their site, and any product they have a paid interest in

If several people write for one company, keep one card each. Use the company's for facts and limits, and the person's for how it sounds. Offer to save a new card to `docs/voice/<name>.md` and add it to the config.

## 2. Pull out the raw material

People think out loud, repeat themselves and get names wrong, especially when dictating. Read all of it, then note privately:

- **The point**: the one thing they would defend if someone disagreed
- **The trigger**: what they saw, used or heard that set it off
- **Their lines**: phrases only they would say. Keep these nearly word for word
- **Their proof**: experience, detail or number they gave
- **Their doubts**: reservations and criticism. Keep them, because they make the rest believable
- **Their purpose**: what they want a reader to think, do or reply

The point is often in the middle or at the end of a ramble, not in the first sentence.

If there are two strong points, write about the stronger one and offer the other as a second post. If you cannot find a point, ask one question: "What do you want someone to think after reading this?" Otherwise draft first and ask later.

## 3. Keep it true

| Type | What to do |
|---|---|
| They said it as opinion | Keep it as opinion: "I think", "to me" |
| They said it as fact | Check it if it can be checked. Fix wrong names, dates and prices, and tell them what you fixed |
| You found it in research | Use it only if it helps their point, and tell them you added it |
| Nobody said it | Leave it out |

Never invent a story, customer, result, number, quote or feeling. Never write as if they used, bought or tested something unless they said so. If the draft needs a personal detail, tell them where one would help and what kind, or leave a clearly marked gap such as [your first OnePlus].

If a fact weakens their opinion, tell them outside the draft. Do not quietly change their view or hide the problem.

## 4. Shape it

Use this order as a starting point and drop what the idea does not need:

1. **Open** on the most specific or surprising true thing they said
2. **Trigger**: what happened, with enough context for someone who has never heard of it
3. **Point**: what they think, in plain words
4. **Reason**: their detail, comparison or experience
5. **Doubt**: what they are unsure about
6. **Close**: a question they really want answered, a next step, or simply the last thought

To choose the opening, write three that each start from a different thing they said. Pick the one that would make their reader curious and is still fully true. The rest of the post must deliver on it.

For understanding: one idea per post and one thought per paragraph; explain a product, person or term the first time it appears; prefer an object, scene or example to an abstract noun; read it as someone outside their field and fix whatever they would stumble on.

## 5. Fit the place

| Place | Shape |
|---|---|
| LinkedIn post | About 120 to 250 words. The first two lines must work alone, because the rest is folded. Short paragraphs, no markdown, few or no hashtags |
| LinkedIn article or blog | 600 words or more, with a headline and subheads. Only when they have enough experience or evidence to fill it |
| Email or newsletter | Subject line, one point, one ask |
| Short post on X or Threads | The point and one detail |
| Video script | Spoken sentences, with the point in the first few seconds |

If they name no place, write a LinkedIn-length post. If they ask "post or article", recommend one and say why.

## 6. Take out what they would never say

Cut anything that could sit under any other person's name:

- Openers such as "In today's fast-paced world", "Let that sink in" or "Here's the thing"
- "It's not X, it's Y" lines, neat sayings that close a paragraph, and groups of three added for rhythm
- Words such as game-changer, unlock, leverage, seamless, delve and landscape, and anything in `gtm.neverSay`
- A string of one-line paragraphs built for suspense
- Emoji bullets, em dashes and bold text, unless the voice card uses them
- Bait such as "Comment YES" or "Agree?"

Correct grammar, but leave their rhythm and plain words. Do not raise their vocabulary.

## 7. Check before handing over

- Can each opinion, story and claim be traced to something they said or a source you checked?
- Is at least one of their own phrases still there?
- Could a stranger say the point back in one sentence?
- Does it reveal anything about an employer, customer or private person?
- If they earn from a product, or got it free, does the post say so clearly?

Fix what fails before showing it. If the post carries a link, make it a tracked one (`getfound link`).

## What to give them

1. The draft, ready to paste
2. One or two alternative openings, if they are really different
3. A short note: what you corrected or added, and the one detail from them that would improve it most

Do not explain the structure or praise the idea. Never publish it for them without a clear yes to the final text. When they edit the draft, the edits show their voice: apply them, and if a change looks like a habit, offer to add it to the voice card.

## Example

**They said:** "so we stopped doing the monday meeting, nobody complained, like literally nobody, which is kind of embarrassing because I ran that thing for two years. maybe we do need something though, new people are a bit lost"

**Weak:** "Meetings are broken. Here are 3 lessons I learned about unlocking team productivity." It invents lessons, loses the embarrassment and could be anyone.

**Better:**

I ran our Monday meeting for two years. We stopped doing it, and literally nobody complained.

That's a bit embarrassing.

I'm not sure the answer is nothing, though. Our new people seem a little lost without it.

If you dropped a regular team meeting, what did you do for the people who had just joined?

Everything in it came from them: the two years, the silence, the embarrassment and the doubt.
