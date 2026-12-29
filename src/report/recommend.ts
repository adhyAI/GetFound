import fs from "node:fs";
import path from "node:path";
import type { DB } from "../db/db.js";
import type { Config } from "../config/schema.js";
import { dataDir } from "../config/load.js";
import { daysAgoET, todayET } from "../db/db.js";
import { askClaude } from "../llm/client.js";
import { buildSummary, promptBreakdown } from "./summary.js";
import { renderMarkdown } from "./markdown.js";
import { diagnose } from "./diagnose.js";

/**
 * SAGE "Generate" step: turn the data into a weekly brief another team could execute.
 * Owner map and the four actions come from Profound University ("Making the AEO loop repeatable").
 */
export async function recommend(db: DB, cfg: Config, opts: { since?: string; write?: boolean } = {}): Promise<{ markdown: string; path?: string }> {
  const from = opts.since ?? daysAgoET(13);
  const s = buildSummary(db, cfg, { from, to: todayET() });
  const losing = promptBreakdown(db, cfg, { from, to: todayET() }).slice(0, 40); // all prompts, lowest visibility first
  const diag = diagnose(db, cfg, {});
  const report = renderMarkdown(s);

  const prompt = `You are an AEO (Answer Engine Optimization) strategist. Using ONLY the data below, write a weekly action brief for the team at ${cfg.brand.name} (category: ${cfg.category}; site: ${cfg.brand.domains.join(", ") || "unknown"}).

Method (follow strictly):
- For each opportunity pick exactly one of four actions: CREATE owned content · IMPROVE existing content · EARN media/reviews/listicles · ACCEPT structural limit (and reallocate).
- Every brief must name: the target prompts (ids + text), the platforms where we lose, the competitor pages AI currently cites that we should study, the owner (product marketing = landing pages/messaging; product = integration docs; content = blog/category authority; partnerships = partner pages; PR = press; customer success = reviews/case studies), and a measurable check (which prompts/metric should move, expecting impact 2–4 weeks after publishing).
- On-page guidance when relevant: put a direct answer in the title and first line, a one-sentence definition, a reusable summary line AI can lift verbatim, dated/fresh content, named entities (the brand next to the claim), FAQ-style sections, schema markup.
- Off-page: reviews (G2/Capterra), best-of listicles on the domains that are cited most, PR on cited publishers, consistency of the brand description across the web.
- Be concrete and skeptical. If the data is too thin (few days or few runs), say so and recommend what to collect.
- Output Markdown with sections: Summary (3 bullets with numbers), Top 5 opportunities (each with the fields above), Config hygiene (unmapped brands to add/exclude, prompts to fix), Next week's checklist.

=== DASHBOARD ===
${report}

=== ALL PROMPTS, LOWEST VISIBILITY FIRST (prompt id · type · visibility · brands AI named) ===
${losing.map((p) => `- [${p.promptId}] (${p.type}) ${p.text} → ${p.visibility === null ? "no brands" : (p.visibility * 100).toFixed(0) + "%"}; named: ${p.brandsSeen.join(", ") || "none"}`).join("\n") || "(none)"}

=== DROP DIAGNOSIS ===
${diag.text}
`;
  const md = await askClaude(prompt, { model: cfg.llm.model, maxTokens: 6000 });
  const out = `# AEO weekly brief — ${cfg.brand.name} — ${todayET()}\n\n${md.trim()}\n`;
  let p: string | undefined;
  if (opts.write !== false) {
    const dir = path.join(dataDir(), "briefs");
    fs.mkdirSync(dir, { recursive: true });
    p = path.join(dir, `${todayET()}.md`);
    fs.writeFileSync(p, out, "utf8");
  }
  return { markdown: out, path: p };
}
