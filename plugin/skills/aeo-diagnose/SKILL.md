---
name: aeo-diagnose
description: Diagnose an AI-visibility drop (or jump) with GetFound's six-question method — platforms, topics, prompts, citations, scope, root cause → action. Use when the user says "visibility dropped", "why did we fall in ChatGPT", "what changed".
---

# Diagnose a visibility change

Run `getfound diagnose --window 7` (or MCP `aeo_diagnose`). The output follows Profound University's six questions:

1. **Which platforms moved?** Set the platform before reading anything else.
2. **Which topics fell furthest?** Open the largest drop.
3. **Which prompts inside those topics changed?** Look for prompts that flipped on specific engines.
4. **What changed in the citations?** Which domains gained/lost citations per run; did owned citation share move?
5. **One platform or all?** One engine → likely a model/retrieval change on that engine (check for a model release; annotate the date). All engines → our content or the citation supply changed (a cited page went stale, a competitor published, a listicle changed).
6. **Root cause → one action**: create owned content · improve existing content · pursue earned media · accept a structural limit and reallocate.

Rules:
- First check `significant`: if the move is within normal daily movement, say so and do not recommend action.
- A diagnosis is "not 'we dropped'": it names the prompts, the platforms, the citation change and the action.
- Content impact usually shows 2–4 weeks after publishing, so compare against the right window.
- Hand the prompts and competitor pages to `/aeo weekly` for briefs.
