---
name: aeo-browser-capture
description: Capture answer-engine responses yourself using the Claude in Chrome browser tools and store them in GetFound (aeo_ingest_answer) — the zero-setup alternative to `getfound run`. Use when the user has Claude in Chrome and asks you to "check ChatGPT/Perplexity for these prompts" or when the CDP driver is blocked.
---

# Browser capture via Claude in Chrome

Use this when the `mcp__claude-in-chrome__*` tools are available (read the `chrome-browser` skill first if present). You act as the capture driver; GetFound stores and scores.

## Procedure
1. Get the work list: MCP `aeo_plan_run` with `limit` (e.g. 10) and the engines the user wants. Each job has `promptId`, `engine`, `personaId`, `text`. If `personaId` is non-empty, prepend the persona description from `getfound.config.yaml` to the text, then a blank line.
2. For each job, in the user's Chrome:
   - **chatgpt**: open `https://chatgpt.com/?temporary-chat=true`, paste the text, send, wait until streaming stops. Collect: full answer text; every outbound link/citation URL (expand "Sources" if present); the search queries ChatGPT shows while searching (fan-outs), if visible.
   - **perplexity**: open `https://www.perplexity.ai/`, ask, wait. Collect answer text; the numbered sources' URLs; the "Searching…" step queries.
   - **gemini**: `https://gemini.google.com/app`; collect answer text and source links (expand sources).
   - **claude**: `https://claude.ai/new`; collect answer text, cited URLs, and the web-search queries if shown.
   - **aimode**: `https://www.google.com/search?udm=50&q=<encoded text>`; collect the AI Mode answer text and its link URLs.
   Use a fresh/temporary chat per prompt so answers do not condition each other. Do not log in to accounts the user did not authorise; if a login wall appears, stop and tell the user to run `getfound login` or sign in.
3. Store immediately: MCP `aeo_ingest_answer` with `promptId`, `engine`, `answerText` (verbatim, full), `citations` (URLs, in order), `fanouts`, `personaId`. GetFound analyses mentions, citations and sentiment on ingest.
4. Pace yourself: a few seconds between prompts on the same engine. Report captured/failed per engine at the end and point to `/aeo dashboard`.

Never paraphrase or shorten the answer text — metrics depend on the exact brand names and order in the response.
