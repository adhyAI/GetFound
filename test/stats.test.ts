import { describe, it, expect } from "vitest";
import { estimate, pairedTest, overallVerdict, dayToDaySd, engineEstimate, tCdf, type Obs } from "../src/metrics/stats.js";
import { interval, mde, baselineNote, analysisNote, delta } from "../src/report/fmt.js";
import { promptTrends, changedThisWeek } from "../src/report/trends.js";
import type { RunRow } from "../src/metrics/query.js";

const o = (engine: string, promptId: string, date: string, value: number): Obs => ({ engine, promptId, date, value });

/** 6 prompts × 7 days on two engines; p1–p3 always name us on A, p4–p6 never; B names us on even days for every prompt. */
function fixture(): Obs[] {
  const out: Obs[] = [];
  for (let d = 1; d <= 7; d++) {
    const date = `2026-12-0${d}`;
    for (let p = 1; p <= 6; p++) {
      out.push(o("A", `p${p}`, date, p <= 3 ? 1 : 0));
      out.push(o("B", `p${p}`, date, d % 2 === 0 ? 1 : 0));
    }
  }
  return out;
}

describe("prompt-unit estimate", () => {
  it("averages per-prompt values, then engines with equal weight", () => {
    const obs = fixture();
    expect(engineEstimate(obs.filter((x) => x.engine === "A"))).toBeCloseTo(0.5, 9);
    expect(engineEstimate(obs.filter((x) => x.engine === "B"))).toBeCloseTo(3 / 7, 9);
    const e = estimate(obs);
    expect(e.value).toBeCloseTo((0.5 + 3 / 7) / 2, 9);
    expect(e.prompts).toBe(6);
    expect(e.days).toBe(7);
    expect(e.engines).toBe(2);
    expect(e.note).toBe("");
  });

  it("bootstrap-over-days interval is seeded, contains the estimate, and is clipped to [0,1]", () => {
    const e = estimate(fixture());
    expect(e.lo).not.toBeNull();
    expect(e.lo!).toBeLessThanOrEqual(e.value!);
    expect(e.hi!).toBeGreaterThanOrEqual(e.value!);
    expect(e.lo!).toBeGreaterThanOrEqual(0);
    expect(e.hi!).toBeLessThanOrEqual(1);
    // engine A never varies by day → its contribution is fixed; B alternates 0/1 by day → width comes from B only
    expect(e.hi! - e.lo!).toBeGreaterThan(0.1);
    expect(e.hi! - e.lo!).toBeLessThan(0.5);
    const again = estimate(fixture());
    expect(again.lo).toBe(e.lo);
    expect(again.hi).toBe(e.hi);
    // pinned values for the default seed
    expect(e.lo).toMatchInlineSnapshot(`0.3214285714285714`);
    expect(e.hi).toMatchInlineSnapshot(`0.6785714285714286`);
  });

  it("a constant series has zero noise and an interval of zero width", () => {
    const e = estimate(fixture().filter((x) => x.engine === "A"));
    expect(e.lo).toBeCloseTo(0.5, 9);
    expect(e.hi).toBeCloseTo(0.5, 9);
    expect(e.mde).toBe(0);
    expect(e.note).toBe("1 engine");
  });

  it("MDE follows 1.96 · sd(day change)/√2 / √prompts", () => {
    const obs = fixture().filter((x) => x.engine === "B");
    // every change is ±1 → sd(changes) = sqrt(n/(n-1)) with n=36 changes
    const n = 36;
    const sdChanges = Math.sqrt(n / (n - 1));
    expect(dayToDaySd(obs)).toBeCloseTo(sdChanges / Math.SQRT2, 9);
    expect(estimate(obs).mde).toBeCloseTo((1.96 * sdChanges) / Math.SQRT2 / Math.sqrt(6), 9);
  });

  it("small-n rules", () => {
    expect(estimate([])).toMatchObject({ value: null, lo: null, hi: null, prompts: 0, days: 0, mde: null, note: "no data" });
    const few = fixture().filter((x) => ["p1", "p2"].includes(x.promptId));
    expect(estimate(few).note).toBe("too few prompts");
    const oneDay = fixture().filter((x) => x.date === "2026-12-01");
    const e = estimate(oneDay);
    expect(e.lo).toBeNull();
    expect(e.days).toBe(1);
    expect(e.mde).toBeNull();
  });
});

describe("paired noise test", () => {
  it("calls a consistent per-prompt shift significant and random scatter noise", () => {
    const before = ["p1", "p2", "p3", "p4", "p5", "p6"].map((p) => o("A", p, "d1", 0.2));
    const after = ["p1", "p2", "p3", "p4", "p5", "p6"].map((p, i) => o("A", p, "d2", 0.6 + (i % 2 ? 0.05 : -0.05)));
    const r = pairedTest(before, after);
    expect(r.n).toBe(6);
    expect(r.diff).toBeCloseTo(0.4, 9);
    expect(r.p!).toBeLessThan(0.001);
    expect(r.significant).toBe(true);
    const scatter = ["p1", "p2", "p3", "p4", "p5", "p6"].map((p, i) => o("A", p, "d2", 0.2 + (i % 2 ? 0.3 : -0.3)));
    const s = pairedTest(before, scatter);
    expect(s.diff).toBeCloseTo(0, 9);
    expect(s.significant).toBe(false);
  });

  it("needs at least 5 paired prompts and handles zero variance", () => {
    const b = ["p1", "p2", "p3"].map((p) => o("A", p, "d1", 0));
    const a = ["p1", "p2", "p3"].map((p) => o("A", p, "d2", 1));
    const r = pairedTest(b, a);
    expect(r.significant).toBe(false);
    expect(r.note).toBe("no variance");
    expect(pairedTest(b.slice(0, 1), a.slice(0, 1)).note).toBe("too few prompts");
    expect(pairedTest(b, b).p).toBe(1);
  });

  it("t distribution CDF matches tables", () => {
    expect(tCdf(0, 5)).toBeCloseTo(0.5, 9);
    expect(tCdf(2.571, 5)).toBeCloseTo(0.975, 3);
    expect(tCdf(1.96, 1e6)).toBeCloseTo(0.975, 3);
  });

  it("overall verdict needs two significant engines and the 3-pt minimum effect", () => {
    const sig = { n: 10, diff: 0.1, p: 0.01, significant: true, note: "" as const };
    const ns = { n: 10, diff: 0.1, p: 0.4, significant: false, note: "" as const };
    expect(overallVerdict([sig, sig], 0.1).real).toBe(true);
    expect(overallVerdict([sig, ns], 0.1).real).toBe(false);
    expect(overallVerdict([sig, sig], 0.02).real).toBe(false);
    expect(overallVerdict([ns, ns], 0.2).reason).toMatch(/no engine/);
    expect(overallVerdict([sig], null).reason).toBe("no comparable data");
  });
});

describe("fmt", () => {
  it("prints intervals, notes, MDE, baseline and analysis lines the same way everywhere", () => {
    const e = estimate(fixture());
    expect(interval(e)).toBe("46% (32–68%, 6 prompts)");
    expect(interval(estimate([]))).toBe("— (no data)");
    expect(interval(estimate(fixture().filter((x) => x.date === "2026-12-01")))).toBe("25% (6 prompts, 1 day)");
    expect(interval(estimate(fixture().filter((x) => x.engine === "A")))).toBe("50% (50–50%, 6 prompts, 1 engine)");
    expect(mde(e)).toMatch(/^smallest detectable move ≈ \d+ pts at 6 prompts$/);
    expect(mde(estimate([]))).toBe("");
    expect(baselineNote({ ready: true, engines: [{ engine: "chatgpt", days: 9 }] })).toBe("");
    expect(baselineNote({ ready: false, engines: [{ engine: "chatgpt", days: 9 }, { engine: "gemini", days: 2 }] })).toBe("No baseline yet: gemini has 2 days of data (7 needed). Treat every number as provisional.");
    expect(baselineNote({ ready: false, engines: [] })).toMatch(/no answers captured/);
    expect(analysisNote(0, 0)).toBe("");
    expect(analysisNote(3, 1)).toMatch(/3 answers await Claude analysis.*1 answer were cut off/);
    expect(delta(0.5, 0.4, { pct: true })).toEqual({ text: "+10.0 pts", good: true });
    expect(delta(2, 3, { lowerIsBetter: true })).toEqual({ text: "-1.00", good: true });
    expect(delta(null, 1)).toEqual({ text: "(no prior)", good: null });
  });
});

describe("trend lines", () => {
  const row = (promptId: string, engine: string, runDate: string, brands: string[]): RunRow => ({ executionId: 0, promptId, topicId: "t", promptType: "discovery", intent: "commercial", tags: [], runDate, region: "US", personaId: "", engine, brands, citations: [], citationCategories: [] });
  it("finds first/last seen, lost, gained and new competitors", () => {
    const history = [
      row("p1", "chatgpt", "2026-12-10", ["Us", "X"]),
      row("p1", "chatgpt", "2026-12-20", ["X"]),
      row("p2", "chatgpt", "2026-12-10", ["X"]),
      row("p2", "chatgpt", "2026-12-20", ["Us"]),
      row("p3", "chatgpt", "2026-12-10", ["X"]),
      row("p3", "chatgpt", "2026-12-20", ["X", "Y"]),
      row("p4", "chatgpt", "2026-12-10", ["Us"]),
      row("p4", "chatgpt", "2026-12-20", ["Us"]),
    ];
    const now = history.filter((r) => r.runDate >= "2026-12-15");
    const before = history.filter((r) => r.runDate < "2026-12-15");
    const t = promptTrends(history, now, before, "Us", ["X", "Y"], new Map([["p1", "one"]]));
    const by = Object.fromEntries(t.map((x) => [x.promptId, x]));
    expect(by.p1).toMatchObject({ change: "lost", changedOn: ["chatgpt"], text: "one" });
    expect(by.p1.engines[0]).toMatchObject({ firstSeen: "2026-12-10", lastSeen: "2026-12-10", now: false, before: true });
    expect(by.p2).toMatchObject({ change: "gained" });
    expect(by.p3).toMatchObject({ change: "competitor", newCompetitors: ["Y"] });
    expect(by.p4.change).toBeNull();
    expect(changedThisWeek(t).map((x) => x.promptId)).toEqual(["p1", "p3", "p2"]);
  });
});
