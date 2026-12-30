import { describe, it, expect } from "vitest";
import { configExists, loadConfig } from "../../src/config/load.js";
import { engineMatrix, renderMatrix } from "../../src/engines/doctor.js";

/**
 * The smoke matrix against the live, signed-in engines (pnpm test:live). Skipped without a config.
 * Supported engines must find the input and read an answer; perplexity and gemini must also cite.
 */
describe.skipIf(!configExists())("live engine matrix", () => {
  it("captures on every configured engine", async () => {
    const cfg = loadConfig();
    const rows = await engineMatrix(cfg, { public: process.env.GETFOUND_LIVE_PUBLIC === "1" });
    console.log(renderMatrix(rows, process.env.GETFOUND_LIVE_PUBLIC === "1"));
    const supported = rows.filter((r) => ["chatgpt", "perplexity", "gemini", "claude"].includes(r.engine));
    expect(supported.filter((r) => r.failed).map((r) => `${r.engine}: ${r.error ?? r.status}`)).toEqual([]);
  });
});
