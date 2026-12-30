/**
 * The one place numbers are turned into text. format.ts (terminal), markdown.ts, weekly.ts and
 * the MCP summary all import from here so every surface says the same thing the same way.
 */
import type { Estimate } from "../metrics/stats.js";

export const pct = (v: number | null | undefined, digits = 0): string => (v === null || v === undefined || Number.isNaN(v) ? "—" : `${(v * 100).toFixed(digits)}%`);
export const num = (v: number | null | undefined, digits = 1): string => (v === null || v === undefined || Number.isNaN(v) ? "—" : v.toFixed(digits));
export const pts = (v: number | null | undefined, digits = 1): string => (v === null || v === undefined || Number.isNaN(v) ? "—" : `${v > 0 ? "+" : ""}${(v * 100).toFixed(digits)} pts`);

/** Plain (uncoloured) delta text; the terminal colours it. Returns "" when either side is missing. */
export function delta(cur: number | null, prev: number | null, opts: { pct?: boolean; lowerIsBetter?: boolean } = {}): { text: string; good: boolean | null } {
  if (cur === null || prev === null) return { text: "(no prior)", good: null };
  const d = cur - prev;
  if (Math.abs(d) < 1e-9) return { text: "±0", good: null };
  return { text: opts.pct ? pts(d) : `${d > 0 ? "+" : ""}${d.toFixed(2)}`, good: opts.lowerIsBetter ? d < 0 : d > 0 };
}

/**
 * `42% (31–54%, 12 prompts)`; with no interval `42% (12 prompts, 1 day)`; with no data `— (no data)`.
 * Notes ("too few prompts", "1 engine") are appended.
 */
export function interval(e: Estimate | null | undefined, digits = 0): string {
  if (!e || e.value === null) return "— (no data)";
  const parts: string[] = [];
  if (e.lo !== null && e.hi !== null) parts.push(`${(e.lo * 100).toFixed(digits)}–${(e.hi * 100).toFixed(digits)}%`);
  parts.push(`${e.prompts} prompt${e.prompts === 1 ? "" : "s"}`);
  if (e.lo === null) parts.push(`${e.days} day${e.days === 1 ? "" : "s"}`);
  if (e.note) parts.push(e.note);
  return `${pct(e.value, digits)} (${parts.join(", ")})`;
}

/** "smallest real move ≈ 6 pts" or "" when the noise cannot be estimated yet. */
export function mde(e: Estimate | null | undefined): string {
  if (!e || e.mde === null) return "";
  return `smallest detectable move ≈ ${(e.mde * 100).toFixed(e.mde < 0.01 ? 1 : 0)} pts at ${e.prompts} prompts`;
}

export interface BaselineInfo {
  ready: boolean;
  /** configured engines with ≥1 ok row and how many distinct days each has */
  engines: { engine: string; days: number }[];
}

/** One line for every surface. "" when the baseline stands. */
export function baselineNote(b: BaselineInfo | null | undefined, needDays = 7): string {
  if (!b) return "";
  if (!b.engines.length) return "No baseline yet: no answers captured. Run `getfound run`.";
  if (b.ready) return "";
  const short = b.engines.filter((e) => e.days < needDays);
  return `No baseline yet: ${short.map((e) => `${e.engine} has ${e.days} day${e.days === 1 ? "" : "s"}`).join(", ")} of data (${needDays} needed). Treat every number as provisional.`;
}

export function analysisNote(pending: number, truncated: number): string {
  const parts: string[] = [];
  if (pending) parts.push(`${pending} answer${pending === 1 ? "" : "s"} await Claude analysis (brand discovery and sentiment incomplete) — run \`getfound reanalyze\``);
  if (truncated) parts.push(`${truncated} answer${truncated === 1 ? "" : "s"} were cut off at the timeout and are excluded (\`--include-truncated\` to count them)`);
  return parts.join(". ");
}
