import { describe, it, expect } from "vitest";
import { ConfigSchema } from "../src/config/schema.js";
import { findMentions } from "../src/analyze/mentions.js";
import { classifyCitation } from "../src/analyze/citations.js";
import { validatePrompt } from "../src/prompts/validate.js";

const cfg = ConfigSchema.parse({
  category: "project management software for agencies",
  brand: { name: "Acme PM", aliases: ["AcmePM", "Acme"], domains: ["acmepm.com"] },
  competitors: [
    { name: "Asana", domains: ["asana.com"] },
    { name: "Monday.com", aliases: ["Monday"], domains: ["monday.com"] },
  ],
  topics: [{ id: "agency-pm", name: "Agency PM", attributes: ["time tracking"] }],
});

describe("mentions", () => {
  it("orders brands by first appearance and respects word boundaries", () => {
    const m = findMentions("Top picks: Asana, then Acme PM. Monday is also fine. Not 'Acmeish'.", cfg);
    expect(m.map((x) => x.brand)).toEqual(["Asana", "Acme PM", "Monday.com"]);
    expect(m[1].position).toBe(2);
  });
});

describe("citation classifier", () => {
  it("applies precedence owned → competition → social → pr_wire → institutions → earned_media → other", () => {
    expect(classifyCitation("https://www.acmepm.com/pricing", cfg)).toBe("owned");
    expect(classifyCitation("https://asana.com/guide", cfg)).toBe("competition");
    expect(classifyCitation("https://www.reddit.com/r/agency", cfg)).toBe("social");
    expect(classifyCitation("https://www.prnewswire.com/x", cfg)).toBe("pr_wire");
    expect(classifyCitation("https://en.wikipedia.org/wiki/PM", cfg)).toBe("earned_institutions");
    expect(classifyCitation("https://www.g2.com/categories/pm", cfg)).toBe("earned_media");
    expect(classifyCitation("https://randomsite.io/x", cfg)).toBe("other");
  });
  it("user rules win", () => {
    const c2 = { ...cfg, citationRules: [{ match: "medium.com/@acme", category: "owned" }] };
    expect(classifyCitation("https://medium.com/@acme/post", c2)).toBe("owned");
    expect(classifyCitation("https://medium.com/@other/post", c2)).toBe("social");
  });
});

describe("prompt validator (six types)", () => {
  it("rejects discovery prompts that name the brand", () => {
    const issues = validatePrompt({ text: "Is Acme PM the best project management tool?", type: "discovery", intent: "commercial", topicId: "agency-pm" }, cfg);
    expect(issues.some((i) => i.level === "error" && /must not name your brand/.test(i.message))).toBe(true);
  });
  it("warns on missing trigger word", () => {
    const issues = validatePrompt({ text: "How do small teams keep their work organised?", type: "discovery", intent: "commercial", topicId: "agency-pm" }, cfg);
    expect(issues.some((i) => /trigger word/.test(i.message))).toBe(true);
  });
  it("accepts a good competitor prompt", () => {
    const issues = validatePrompt({ text: "Acme PM or Asana for a ten-person agency? Which would you recommend?", type: "competitor", intent: "commercial", topicId: "agency-pm" }, cfg);
    expect(issues.filter((i) => i.level === "error")).toHaveLength(0);
  });
  it("market perception must not name anyone", () => {
    const issues = validatePrompt({ text: "How should an agency evaluate tools like Monday?", type: "market_perception", intent: "informational", topicId: "agency-pm" }, cfg);
    expect(issues.some((i) => i.level === "error")).toBe(true);
  });
});
