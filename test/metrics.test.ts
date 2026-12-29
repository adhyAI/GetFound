import { describe, it, expect } from "vitest";
import { visibility, shareOfVoice, averagePosition, citationShare, sentimentPositive, visibilityRank, type RunFacts } from "../src/metrics/compute.js";

const r = (engine: string, brands: string[], cits: string[] = []): RunFacts => ({ engine, brands, citationCategories: cits });

describe("Profound metric formulas", () => {
  // Engine A: 5 runs with brands, "Us" in 2 → 0.40. Engine B: 5 runs, "Us" in 3 → 0.60. Mean = 0.50.
  // Pooled would be 5/10 = 0.50 here, so make B have 10 runs with 6 → still 0.60 but pooled = 8/15 = 0.533 ("wrong").
  const runs: RunFacts[] = [
    r("A", ["Us", "X"]), r("A", ["X"]), r("A", ["Us"]), r("A", ["Y", "X"]), r("A", ["X"]), r("A", []),
    ...Array.from({ length: 6 }, () => r("B", ["X", "Us"])),
    ...Array.from({ length: 4 }, () => r("B", ["Y"])),
  ];

  it("visibility averages per-engine scores with equal weight and excludes no-brand runs", () => {
    expect(visibility(runs, "Us")).toBeCloseTo(0.5, 5);
    // pooled (wrong) would be 8/15
    expect(visibility(runs, "Us")).not.toBeCloseTo(8 / 15, 2);
  });

  it("share of voice counts each brand once per run", () => {
    // A: total brand mentions = 2+1+1+2+1 = 7, Us in 2 runs → 2/7. B: total = 6*2 + 4 = 16, Us 6 → 6/16. mean = (0.2857+0.375)/2
    expect(shareOfVoice(runs, "Us")).toBeCloseTo((2 / 7 + 6 / 16) / 2, 5);
  });

  it("average position: first brand = 1, averaged only over engines where the brand appeared", () => {
    // A: Us positions 1,1 → 1.0 ; B: Us position 2 ×6 → 2.0 ; mean 1.5
    expect(averagePosition(runs, "Us")).toBeCloseTo(1.5, 5);
    expect(averagePosition(runs, "Nobody")).toBeNull();
  });

  it("citation share per engine then mean", () => {
    const cr = [r("A", [], ["owned", "other", "other", "other"]), r("B", [], ["owned", "owned"])];
    expect(citationShare(cr, "owned")).toBeCloseTo((0.25 + 1) / 2, 5);
  });

  it("sentiment: positive + negative = 100", () => {
    const claims = [
      { engine: "A", polarity: "positive" }, { engine: "A", polarity: "negative" }, { engine: "A", polarity: "positive" },
      { engine: "B", polarity: "negative" },
    ];
    expect(sentimentPositive(claims)).toBeCloseTo((200 / 3 + 0) / 2, 5);
  });

  it("rank by visibility among tracked brands", () => {
    expect(visibilityRank(runs, ["Us", "X", "Y"], "X")).toBe(1);
    expect(visibilityRank(runs, ["Us", "X", "Y"], "Us")).toBe(2);
    expect(visibilityRank(runs, ["Us", "X", "Y", "Z"], "Z")).toBeNull();
  });
});
