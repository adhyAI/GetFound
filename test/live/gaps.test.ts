import { describe, it, expect } from "vitest";
import { configExists, loadConfig } from "../../src/config/load.js";
import { collectReviews } from "../../src/gtm/gaps/collectors/review-sites.js";
import { seedsFrom } from "../../src/gtm/gaps/seeds.js";

/**
 * Review sites through the signed-in GetFound Chrome profile (pnpm test:live). Skipped without
 * a config. A site may be blocked: that is reported, not failed; a selector_miss is the failure,
 * because it means review-selectors.json needs an update.
 */
describe.skipIf(!configExists())("live review-site reader", () => {
  it("reads 1–3 star reviews of a configured competitor or reports blocked", async () => {
    const cfg = loadConfig();
    const rival = cfg.competitors[0]?.name ?? "Calendly";
    const seeds = seedsFrom({ name: cfg.brand.name, oneLiner: cfg.category, category: cfg.category, jobs: [], features: [], limits: [], pricing: "", payer: "", rivalsNamed: [rival], sources: [] }, cfg);
    const r = await collectReviews(seeds, cfg, { sites: ["g2", "trustpilot"], maxPages: 1, onProgress: (m) => console.log(m) });
    for (const s of r.results) console.log(`${s.source}: ${s.status} ${s.items.length} ${s.note ?? ""}`);
    expect(r.results.filter((s) => s.status === "selector_miss" || s.status === "error").map((s) => `${s.source}: ${s.note}`)).toEqual([]);
  });
});
