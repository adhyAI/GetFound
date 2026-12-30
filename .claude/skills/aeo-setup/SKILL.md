---
name: aeo-setup
description: Set up AEO tracking for a brand with GetFound — config (category, brand aliases, competitors, topics, personas) and the six-type prompt library. Use when the user wants to start tracking AI visibility, says "set up AEO", "track my brand in ChatGPT", or has no getfound.config.yaml yet.
---

# AEO setup (SAGE: Setup)

Goal: a reviewed `getfound.config.yaml` and 50–150 validated prompts. Identity comes before measurement: decide what you want AI to say about the brand before you measure.

**Shortcut for a new product:** `getfound start https://<site>` runs steps 1–3, the site audit, `doctor --engines` and a two-prompt first capture in one go, is idempotent per day, and ends with the baseline date and the next command. Use it when the person gives you a URL and wants to begin; then do the config review (step 2 below) on the file it wrote, and continue from step 4. It never opens the login window by itself: when it reports engines not signed in, run `getfound login` and `getfound start` again.

## Steps

1. Check prerequisites: `getfound doctor` (install with `npm i -g https://github.com/adhyAI/GetFound/tarball/main` if missing, or use `npx -y -p https://github.com/adhyAI/GetFound/tarball/main getfound …` without installing; Node ≥ 22.13). Chrome must be installed. `getfound doctor --engines` checks that each engine can actually be captured (input found, answer read, sources cited) without storing anything; its job-budget line says how long a daily run will take.
2. Propose the config from the site: `getfound init --from-url https://<site>` (add `--brand`, `--competitors a,b,c` if known). `init` also adds one line to the project's `CLAUDE.md` (creating it if needed) that includes `.getfound/LESSONS.md`, so the growth rules the person records are followed in later sessions. Then **open the YAML and review with the user**:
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
7. Schedule the daily run: `getfound schedule --print` to show the entry, `getfound schedule --install` to register it (Task Scheduler, launchd or cron; the machine must be awake at that hour). Then hand off to `/aeo run`. Say when the baseline will be ready: seven days from the first full run.

## Output to the user
A short summary: category, brand + aliases, competitors, topics with prompt counts by type, personas, engines, and the exact next command.
