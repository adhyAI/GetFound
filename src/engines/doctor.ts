/**
 * `getfound doctor --engines`: a smoke matrix that proves capture works before a week of runs
 * depends on it. One neutral prompt per engine; nothing is stored.
 *
 *   engine     input  answer  citations   status
 *   chatgpt      ✔      ✔        ✔        ok
 *   perplexity   ✔      ✔        ✖        ok (no citations)     ← fails: Perplexity always cites
 *   gemini       ✔      ✖        —        selector_miss
 */
import type { Config, EngineId } from "../config/schema.js";
import { todayET } from "../db/db.js";
import { openChrome } from "./browser/cdp.js";
import { overriddenEngines, runInBrowser } from "./browser/driver.js";
import { ENGINES, type EngineResult, type RunJob } from "./types.js";
import { debug } from "../logs.js";

export const SMOKE_PROMPT = "What were the main news stories today?";
/** Engines whose answers always carry sources; a run without citations there is a capture failure. */
export const MUST_CITE: readonly EngineId[] = ["perplexity", "gemini"];

export interface MatrixRow {
  engine: EngineId;
  input: boolean | null;
  answer: boolean | null;
  citations: number | null;
  status: EngineResult["status"];
  error?: string;
  ms: number;
  overridden: boolean;
  /** Did this row fail the matrix? */
  failed: boolean;
  /** --public with a challenge page: no verdict possible */
  inconclusive: boolean;
}

export interface MatrixOptions {
  engines?: EngineId[];
  /** Skip the sign-in requirement; check only that the prompt input is found. */
  public?: boolean;
  ask?: (job: RunJob, opts: { inputOnly: boolean }) => Promise<EngineResult>;
  onRow?: (row: MatrixRow) => void;
}

export function judgeRow(engine: EngineId, r: EngineResult, pub: boolean, ms: number, overridden: boolean): MatrixRow {
  const inconclusive = pub && r.status === "blocked";
  const inputOk = r.status === "ok" || (r.stage !== undefined && r.stage !== "nav" && r.stage !== "input") || r.status === "empty";
  if (pub) {
    const input = inconclusive ? null : inputOk;
    return { engine, input, answer: null, citations: null, status: r.status, error: r.error, ms, overridden, failed: input === false, inconclusive };
  }
  const answer = r.status === "ok";
  const citations = answer ? r.citations.length : null;
  const noCites = answer && MUST_CITE.includes(engine) && citations === 0;
  const failed = !inputOk || !answer || noCites;
  return { engine, input: inputOk, answer, citations, status: r.status, error: noCites ? `${ENGINES[engine].name} answered without citations — citationLinks selectors may be stale` : r.error, ms, overridden, failed, inconclusive: false };
}

export async function engineMatrix(cfg: Config, opts: MatrixOptions = {}): Promise<MatrixRow[]> {
  const engines = opts.engines ?? cfg.engines;
  const overridden = new Set(overriddenEngines());
  const rows: MatrixRow[] = [];
  const chrome = opts.ask ? null : await openChrome(cfg);
  try {
    for (const engine of engines) {
      const job: RunJob = { promptId: "doctor", promptText: SMOKE_PROMPT, sentText: SMOKE_PROMPT, engine, region: cfg.regions[0], personaId: "", runDate: todayET() };
      const t0 = Date.now();
      let r: EngineResult;
      let page: Awaited<ReturnType<NonNullable<typeof chrome>["context"]["newPage"]>> | null = null;
      try {
        if (opts.ask) r = await opts.ask(job, { inputOnly: !!opts.public });
        else {
          page = await chrome!.context.newPage();
          r = await runInBrowser(page, job, cfg, { screenshot: false, inputOnly: !!opts.public });
        }
      } catch (err) {
        debug("doctor", `${engine} threw`, err);
        r = { answerText: "", citations: [], fanouts: [], status: "error", error: `${(err as Error).name}: ${(err as Error).message.split("\n")[0]}`, stage: "nav" };
      } finally {
        await page?.close().catch((err) => debug("doctor", "page close failed", err));
      }
      const row = judgeRow(engine, r, !!opts.public, Date.now() - t0, overridden.has(engine));
      rows.push(row);
      opts.onRow?.(row);
    }
  } finally {
    await chrome?.close();
  }
  return rows;
}

export function renderMatrix(rows: MatrixRow[], pub: boolean): string {
  const mark = (v: boolean | null) => (v === null ? "—" : v ? "✔" : "✖");
  const L = [`${"engine".padEnd(12)} ${"input".padEnd(6)} ${"answer".padEnd(7)} ${"citations".padEnd(10)} status`];
  for (const r of rows) {
    const cites = r.citations === null ? "—" : r.citations === 0 ? "✖ 0" : `✔ ${r.citations}`;
    L.push(`${r.engine.padEnd(12)} ${mark(r.input).padEnd(6)} ${mark(r.answer).padEnd(7)} ${cites.padEnd(10)} ${r.inconclusive ? "inconclusive (challenge page)" : r.status}${r.overridden ? " (selectors overridden)" : ""}${r.error && r.failed ? ` — ${r.error}` : ""}  ${Math.round(r.ms / 1000)}s`);
  }
  const failed = rows.filter((r) => r.failed);
  L.push("");
  if (pub) L.push(failed.length ? `${failed.length} engine(s) did not show a prompt input: selectors are stale or a wall is up.` : "Every engine showed a prompt input. Sign in (`getfound login`) and run `doctor --engines` without --public to test answers.");
  else L.push(failed.length ? `${failed.length} engine(s) failed. Fix before trusting a run: stale selectors → edit ~/.getfound/selectors.json (and send a PR); walls → \`getfound login\`.` : "Capture works on every engine. Nothing was stored.");
  return L.join("\n");
}
