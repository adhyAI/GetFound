/**
 * Question map ranking: which buyer questions to answer first.
 * Score = 2×fit + proof + win (+ demand when known), as a percentage of the maximum.
 * Fit under 3 or proof under 2 means "skip", however popular the question is.
 */
import { csvObjects } from "./csv.js";

export interface QuestionInput {
  question: string;
  fit: number;
  proof: number;
  win: number;
  demand?: number | null;
  buyer?: string;
  stage?: string;
  source?: string;
  page?: string;
  format?: string;
  [k: string]: unknown;
}

export interface RankedQuestion extends QuestionInput {
  rank: number;
  score: number;
  verdict: "write" | "skip";
  why: string;
}

const num = (v: unknown, name: string, q: string): number | null => {
  if (v === undefined || v === null || String(v).trim() === "") return null;
  const n = Number(v);
  if (!Number.isFinite(n) || n < 0 || n > 5) throw new Error(`${name} must be 0 to 5: ${q}`);
  return n;
};

export function rankQuestions(rows: QuestionInput[]): RankedQuestion[] {
  const scored = rows.map((r) => {
    const q = String(r.question ?? "").trim();
    if (!q) throw new Error("A row has no question");
    const fit = num(r.fit, "fit", q);
    const proof = num(r.proof, "proof", q);
    const win = num(r.win, "win", q);
    const demand = num(r.demand, "demand", q);
    if (fit === null || proof === null || win === null) throw new Error(`Missing fit, proof or win: ${q}`);
    let pts = 2 * fit + proof + win;
    let top = 20;
    if (demand !== null) {
      pts += demand;
      top = 25;
    }
    const why = fit < 3 ? "fit under 3" : proof < 2 ? "nothing original yet" : "";
    return { ...r, question: q, fit, proof, win, demand, score: Math.round((100 * pts) / top), verdict: (why ? "skip" : "write") as "write" | "skip", why, rank: 0 };
  });
  scored.sort((a, b) => (a.verdict === b.verdict ? b.score - a.score : a.verdict === "write" ? -1 : 1));
  return scored.map((r, i) => ({ ...r, rank: i + 1 }));
}

export function parseQuestionsCsv(text: string): QuestionInput[] {
  return csvObjects(text).map((r) => ({ ...r, question: r.question ?? "", fit: Number(r.fit), proof: Number(r.proof), win: Number(r.win), demand: r.demand === "" || r.demand === undefined ? null : Number(r.demand) }));
}

export function renderRanking(rows: RankedQuestion[]): string {
  const L = ["| Rank | Score | Question | Demand | Verdict |", "| --- | --- | --- | --- | --- |"];
  for (const r of rows) L.push(`| ${r.rank} | ${r.score} | ${r.question} | ${r.demand == null ? "unknown" : `${r.demand}/5`} | ${r.verdict === "write" ? "Write" : "Skip: " + r.why} |`);
  const write = rows.filter((r) => r.verdict === "write");
  L.push("");
  L.push(write.length ? `Start with: ${write.slice(0, 3).map((r) => `"${r.question}"`).join(", ")}.` : "Nothing clears the bar yet: raise fit (ask the real buyer) or get something original (a count, a test, a price check).");
  return L.join("\n");
}
