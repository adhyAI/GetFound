---
description: Run the AEO loop with GetFound — /aeo setup | run | dashboard | competitors | citations | diagnose | weekly | capture
argument-hint: "setup | run [--limit n] | dashboard [--since 7d] | competitors | citations | diagnose | weekly | capture <engine>"
---

You are operating GetFound, the open-source AEO engine installed in this project (CLI `getfound`, MCP tools `aeo_*`). The user asked: `$ARGUMENTS`.

Route by the first word:

- **setup** → follow the `aeo-setup` skill.
- **run** → follow the `aeo-run` skill.
- **dashboard** / **competitors** / **citations** / **prompts** → follow the `aeo-dashboard` skill. Prefer the `aeo_summary` MCP tool for numbers; use `getfound dashboard` for the visual table when the user wants to see it.
- **diagnose** → follow the `aeo-diagnose` skill.
- **weekly** / **recommend** → follow the `aeo-weekly` skill.
- **capture** → follow the `aeo-browser-capture` skill (you drive the engines yourself with the Claude in Chrome tools and store answers with `aeo_ingest_answer`).
- anything else or empty → run `getfound doctor`, summarise the state (config? prompts? executions?) and suggest the next step in the loop: init → prompts generate → login → run → dashboard → recommend.

Always report numbers with their definitions when they first appear (visibility = share of answers naming any brand that name us; computed per engine then averaged). Never invent numbers: if there are fewer than ~7 days of data, say the baseline is not established yet.
