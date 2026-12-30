import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import type { Page } from "playwright-core";
import type { EngineId } from "../../config/schema.js";
import type { Config } from "../../config/schema.js";
import { ENGINES, type EngineResult, type RunJob } from "../types.js";
import { homeDir } from "../../config/load.js";
import { isEngineOrJunkUrl } from "../../analyze/citations.js";
import { debug } from "../../logs.js";
import { screenshotsDir } from "./cdp.js";
import DEFAULT_SELECTORS from "./selectors.json" with { type: "json" };

export type SelectorSet = { input: string[]; submit: string[]; answer: string[]; streaming: string[]; citationLinks: string[]; fanouts: string[]; loginWall: string[] };
export type SelectorMap = Record<string, SelectorSet>;

/**
 * Deep-merge a user override into the shipped selectors: per engine, per field. A field in the
 * override replaces that field only; engines and fields it leaves out keep the defaults.
 * (A shallow merge silently dropped every field the user did not repeat.)
 */
export function mergeSelectors(base: SelectorMap, override: unknown): SelectorMap {
  if (!override || typeof override !== "object" || Array.isArray(override)) return base;
  const out: SelectorMap = { ...base };
  for (const [engine, v] of Object.entries(override as Record<string, unknown>)) {
    if (engine === "_comment") continue;
    if (Array.isArray(v)) {
      (out as any)[engine] = v; // top-level lists such as _consentDismiss
      continue;
    }
    if (!v || typeof v !== "object") continue;
    const cur = (base[engine] ?? {}) as Record<string, unknown>;
    const merged: Record<string, unknown> = { ...cur };
    for (const [field, lists] of Object.entries(v as Record<string, unknown>)) if (Array.isArray(lists)) merged[field] = lists.filter((s) => typeof s === "string");
    out[engine] = merged as unknown as SelectorSet;
  }
  return out;
}

export const selectorsOverrideFile = () => path.join(homeDir(), "selectors.json");

let warned = false;
let cached: { map: SelectorMap; overridden: string[] } | null = null;

function loadAll(): { map: SelectorMap; overridden: string[] } {
  if (cached) return cached;
  const base = DEFAULT_SELECTORS as unknown as SelectorMap;
  const file = selectorsOverrideFile();
  let map = base;
  let overridden: string[] = [];
  if (fs.existsSync(file)) {
    try {
      const o = JSON.parse(fs.readFileSync(file, "utf8"));
      map = mergeSelectors(base, o);
      overridden = Object.keys(o).filter((k) => !k.startsWith("_"));
    } catch (err) {
      if (!warned) {
        warned = true;
        console.warn(`! ignoring ${file}: ${(err as Error).message.split("\n")[0]}`);
      }
      debug("selectors", `malformed override ${file}`, err);
    }
  }
  cached = { map, overridden };
  return cached;
}

export function loadSelectors(): SelectorMap {
  return loadAll().map;
}

/** Engines whose selectors come (partly) from ~/.getfound/selectors.json. */
export function overriddenEngines(): string[] {
  return loadAll().overridden;
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function firstVisible(page: Page, sels: string[], timeoutMs: number) {
  const t0 = Date.now();
  while (Date.now() - t0 < timeoutMs) {
    for (const s of sels) {
      const loc = page.locator(s).first();
      if ((await loc.count()) && (await loc.isVisible().catch(() => false))) return loc;
    }
    await sleep(250);
  }
  return null;
}

/** Click away cookie/consent banners so they don't cover the input. Best effort. */
async function dismissConsent(page: Page): Promise<void> {
  const sels = ((loadSelectors() as any)._consentDismiss as string[] | undefined) ?? [];
  for (const s of sels) {
    const loc = page.locator(s).first();
    if ((await loc.count()) && (await loc.isVisible().catch(() => false))) {
      await loc.click({ timeout: 2000 }).catch((err) => debug("driver", "consent click failed", err));
      await sleep(400);
      return;
    }
  }
}

async function anyPresent(page: Page, sels: string[]): Promise<boolean> {
  for (const s of sels) if (await page.locator(s).count()) return true;
  return false;
}

const LOGIN_URL = /\/auth\/login|accounts\.google\.com|\/login\b|\/signup\b|\/challenge|captcha|\/sorry\//i;

/** Is a login, sign-up, captcha or challenge wall showing? URL, engine selectors and a bare "Log in" button all count. */
export async function loginWallShowing(page: Page, sel: SelectorSet): Promise<boolean> {
  if (LOGIN_URL.test(page.url())) return true;
  if (await anyPresent(page, sel.loginWall)) return true;
  const textWall = await page
    .evaluate(() =>
      [...(globalThis as any).document.querySelectorAll("a,button")].some((el: any) => {
        const r = el.getBoundingClientRect();
        return r.width > 0 && r.height > 0 && /^(log ?in|sign ?in|sign ?up|verify you are human)$/i.test((el.textContent || "").trim());
      }),
    )
    .catch((err) => (debug("driver", "text wall check failed", err), false));
  return textWall;
}

/**
 * Decide the status once the answer loop ends. Pure, so the rule is testable:
 *   no text, nothing matched  → aio: empty (no Overview shown) · others: selector_miss (answer container not found)
 *   no text, container matched → aio: selector_miss · others: empty
 *   text, timed out, still growing in the last two polls → ok + truncated
 *   text otherwise → ok
 */
export function classifyCapture(a: { engine: EngineId; text: string; matched: boolean; timedOut: boolean; grew: boolean; timeoutSec: number }): Pick<EngineResult, "status" | "error" | "truncated"> {
  const name = ENGINES[a.engine].name;
  if (!a.text) {
    if (a.engine === "aio") return a.matched ? { status: "selector_miss", error: "AI Overview container found but no text read — selectors may be stale; run `getfound doctor --engines`" } : { status: "empty", error: "no AI Overview shown for this query" };
    if (!a.matched) return { status: "selector_miss", error: `answer container not found on ${name} within ${a.timeoutSec}s — selectors may be stale; run \`getfound doctor --engines\`` };
    return { status: "empty", error: `${name} showed an answer container with no text within ${a.timeoutSec}s` };
  }
  if (a.timedOut && a.grew) return { status: "ok", truncated: true, error: `answer still growing after ${a.timeoutSec}s; stored truncated (raise browser.answerTimeoutSec)` };
  return { status: "ok" };
}

export interface DriveOptions {
  screenshot?: boolean;
  /** doctor --engines --public: stop after the prompt input is found, type nothing. */
  inputOnly?: boolean;
}

/**
 * Generic front-end driver: open engine, type the prompt, wait for the answer to stop changing,
 * extract text + links + visible fan-out queries, screenshot. Engine specifics live in selectors.json.
 */
export async function runInBrowser(page: Page, job: RunJob, cfg: Config, opts: DriveOptions = {}): Promise<EngineResult> {
  const meta = ENGINES[job.engine];
  const sel = loadSelectors()[job.engine];
  const none = { answerText: "", citations: [], fanouts: [] };
  if (!sel) return { ...none, status: "error", error: `no selectors for ${job.engine}`, stage: "nav" };
  const timeout = cfg.browser.answerTimeoutSec * 1000;
  const google = job.engine === "aimode" || job.engine === "aio";

  try {
    if (google) {
      await page.goto(meta.url + encodeURIComponent(job.sentText), { waitUntil: "domcontentloaded", timeout: 45000 });
      await sleep(1000);
      await dismissConsent(page);
      if (await loginWallShowing(page, sel)) return { ...none, status: "blocked", error: `${meta.name} showed a challenge or sign-in page`, stage: "nav" };
      if (opts.inputOnly) return { ...none, status: "ok", stage: "input" };
    } else {
      await page.goto(meta.url, { waitUntil: "domcontentloaded", timeout: 45000 });
      await sleep(1500);
      await dismissConsent(page);
      if (await loginWallShowing(page, sel)) return { ...none, status: "blocked", error: `login required on ${meta.name} — run \`getfound login\``, stage: "nav" };
      const input = await firstVisible(page, sel.input, 20000);
      if (!input) {
        if (await loginWallShowing(page, sel)) return { ...none, status: "blocked", error: `login or captcha wall on ${meta.name} — run \`getfound login\``, stage: "input" };
        return { ...none, status: "selector_miss", error: `prompt input not found on ${meta.name} — selectors may be stale; run \`getfound doctor --engines\``, stage: "input" };
      }
      if (opts.inputOnly) return { ...none, status: "ok", stage: "input" };
      await input.click();
      await page.keyboard.type(job.sentText, { delay: 8 });
      await sleep(300);
      const submit = await firstVisible(page, sel.submit, 1500);
      if (submit) await submit.click();
      else await page.keyboard.press("Enter");
    }

    // Wait for the answer to appear and stabilise. Track whether any answer selector ever matched
    // and whether the text was still growing in the last two polls (truncation rule).
    const t0 = Date.now();
    let lastText = "";
    let stableSince = 0;
    let text = "";
    let matched = false;
    const lens: number[] = [];
    let timedOut = true;
    while (Date.now() - t0 < timeout) {
      await sleep(1000);
      const streaming = sel.streaming.length ? await anyPresent(page, sel.streaming) : false;
      const r = await readAnswer(page, sel.answer, job.engine);
      matched ||= r.matched;
      text = r.text;
      lens.push(text.length);
      if (text && text === lastText && !streaming) {
        if (!stableSince) stableSince = Date.now();
        else if (Date.now() - stableSince > (google ? 2500 : 4000)) {
          timedOut = false;
          break;
        }
      } else {
        stableSince = 0;
        lastText = text;
      }
    }
    const grew = lens.length >= 3 && (lens.at(-1) !== lens.at(-2) || lens.at(-2) !== lens.at(-3));
    const verdict = classifyCapture({ engine: job.engine, text, matched, timedOut, grew, timeoutSec: cfg.browser.answerTimeoutSec });
    if (verdict.status !== "ok") return { ...none, ...verdict, stage: "answer" };

    if ((await loginWallShowing(page, sel)) || /^(sign (in|up)|log in|continue with google)/i.test(text) || /sign (in|up) (to continue|and repeat)/i.test(text.slice(0, 200)))
      return { ...none, status: "blocked", error: `${meta.name} asked for sign-in after the prompt — run \`getfound login\``, stage: "answer" };

    const citations = await collectLinks(page, sel.citationLinks, sel.answer);
    const fanouts = await collectFanouts(page, sel.fanouts);

    let screenshotPath: string | undefined;
    if (opts.screenshot !== false) {
      screenshotPath = path.join(screenshotsDir(), `${job.runDate}_${job.engine}_${job.promptId}${job.personaId ? "_" + job.personaId : ""}.png`);
      await page.screenshot({ path: screenshotPath, fullPage: false }).catch((err) => (debug("driver", "screenshot failed", err), (screenshotPath = undefined)));
    }
    return { answerText: text, citations, fanouts, status: "ok", truncated: verdict.truncated, error: verdict.error, screenshotPath, stage: "done" };
  } catch (err) {
    debug("driver", `${job.engine} ${job.promptId} threw`, err);
    return { ...none, status: "error", error: `${(err as Error).name}: ${(err as Error).message.split("\n")[0]}`.slice(0, 500), stage: "answer" };
  }
}

async function readAnswer(page: Page, sels: string[], engine: EngineId): Promise<{ text: string; matched: boolean }> {
  let matched = false;
  for (const s of sels) {
    const loc = page.locator(s);
    const n = await loc.count();
    if (!n) continue;
    matched = true;
    // Chat UIs: the last assistant message is the answer. Google: concatenate all matching blocks.
    if (engine === "aimode" || engine === "aio") {
      const texts = await loc.allInnerTexts().catch((err) => (debug("driver", "allInnerTexts failed", err), [] as string[]));
      const t = texts.join("\n").trim();
      if (t.length > 40) return { text: t, matched };
    } else {
      const t = (await loc.nth(n - 1).innerText().catch((err) => (debug("driver", "innerText failed", err), ""))).trim();
      if (t) return { text: t, matched };
    }
  }
  return { text: "", matched };
}

async function collectLinks(page: Page, sels: string[], answerSels: string[]): Promise<string[]> {
  const out: string[] = [];
  const tryAdd = (hrefs: string[]) => {
    for (const h of hrefs) if (h && /^https?:/.test(h) && !isEngineOrJunkUrl(h) && !out.includes(h)) out.push(h);
  };
  const hrefsOf = (selector: string) => page.locator(selector).evaluateAll((els) => els.map((e) => (e as any).href as string)).catch((err) => (debug("driver", `links ${selector}`, err), [] as string[]));
  for (const s of sels) {
    tryAdd(await hrefsOf(s));
    if (out.length) break;
  }
  if (!out.length) {
    // Fallback: any outbound links inside the answer block.
    for (const s of answerSels) {
      tryAdd(await hrefsOf(`${s} a[href^='http']`));
      if (out.length) break;
    }
  }
  return out.map(unwrapRedirect);
}

/** Google/Bing/Perplexity sometimes wrap outbound links in redirectors; unwrap when obvious. */
export function unwrapRedirect(u: string): string {
  try {
    const url = new URL(u);
    if (/google\./.test(url.hostname) && url.pathname === "/url") return url.searchParams.get("q") ?? url.searchParams.get("url") ?? u;
    return u;
  } catch {
    return u;
  }
}

async function collectFanouts(page: Page, sels: string[]): Promise<string[]> {
  const out: string[] = [];
  for (const s of sels) {
    const texts = await page.locator(s).allInnerTexts().catch((err) => (debug("driver", `fanouts ${s}`, err), [] as string[]));
    for (const t of texts) {
      const q = t.trim();
      if (q.length > 4 && q.length < 140 && !out.includes(q)) out.push(q);
    }
    if (out.length) break;
  }
  return out.slice(0, 25);
}

export const selectorsFile = () => fileURLToPath(new URL("./selectors.json", import.meta.url));
