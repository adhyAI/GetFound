---
name: aeo-setup
description: Set up AEO tracking for a brand with GetFound — config (category, brand aliases, competitors, topics, personas) and the six-type prompt library. Use when the user wants to start tracking AI visibility, says "set up AEO", "track my brand in ChatGPT", or has no getfound.config.yaml yet.
---

# AEO setup (SAGE: Setup)

Goal: a reviewed `getfound.config.yaml` and 50–150 validated prompts. Identity comes before measurement: decide what you want AI to say about the brand before you measure.

## Steps

1. Check prerequisites: `getfound doctor` (install with `npm i -g https://github.com/adhyAI/GetFound/tarball/main` if missing, or use `npx -y -p https://github.com/adhyAI/GetFound/tarball/main getfound …` without installing; Node ≥ 22.13). Chrome must be installed.
2. Propose the config from the site: `getfound init --from-url https://<site>` (add `--brand`, `--competitors a,b,c` if known). Then **open the YAML and review with the user**:
   - **Competitors are a decision**: irrelevant brands shrink our share, a missing rival inflates our rank. Aim for 4–6 direct competitors an AI would actually name. Review quarterly.
   - **Aliases**: every spelling AI uses (short forms, old names, product names). Missing aliases = false "invisibility".
   - **Topics** = the jobs/use-cases buyers ask about, 5–10 to start, each with 2–4 attributes we want associated with the brand.
   - **Personas** (max 3): first person, with motivations and pain points — those carry the most weight.
   - **excludeBrands** for noise (e.g. generic tools). Never whitelist.
3. Generate prompts: `getfound prompts generate --per-topic 10`. Read the validation output. Six types and their bars:
   - discovery — no brand named, trigger word (tool/software/platform/provider…), returns a list
   - competitor — us + one rival, a use case, explicit "which would you recommend?"
   - validation — yes/no about one capability of ours
   - accuracy — a checkable fact about us (pricing, limits)
   - sentiment — pros and cons of us, by attribute
   - market_perception — how the category is framed, no brand named
   Fix or drop rejected prompts; `getfound prompts add "<text>" --topic <id> --type <type>` for hand-written ones; `getfound prompts import file.csv` for bulk (`topic,prompt,type,tags`).
4. Every prompt carries an `intent:` tag (commercial/informational). Tell the user to filter dashboards by `--intent commercial` when judging buying visibility — informational prompts dilute the aggregate.
5. Sign in once: `getfound login` opens a dedicated Chrome profile with a tab per engine. The user signs in (ChatGPT, Perplexity, Gemini, Claude, Google) and closes the window.
6. Snapshot: `getfound snapshot --note "initial"`. Explain that changing topics/tags/brands re-maps history at read time, so snapshots are the record.
7. Hand off to `/aeo run`.

## Output to the user
A short summary: category, brand + aliases, competitors, topics with prompt counts by type, personas, engines, and the exact next command.
