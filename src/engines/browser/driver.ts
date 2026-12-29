import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import type { Page } from "playwright-core";
import type { EngineId } from "../../config/schema.js";
import type { Config } from "../../config/schema.js";
import { ENGINES, type EngineResult, type RunJob } from "../types.js";
import { homeDir } from "../../config/load.js";
import { isEngineOrJunkUrl } from "../../analyze/citations.js";
import { screenshotsDir } from "./cdp.js";
import DEFAULT_SELECTORS from "./selectors.json" with { type: "json" };

type SelectorSet = { input: string[]; submit: string[]; answer: string[]; streaming: string[]; citationLinks: string[]; fanouts: string[]; loginWall: string[] };

export function loadSelectors(): Record<string, SelectorSet> {
  const base = DEFAULT_SELECTORS as unknown as Record<string, SelectorSet>;
  const override = path.join(homeDir(), "selectors.json");
  if (fs.existsSync(override)) {
    try {
      const o = JSON.parse(fs.readFileSync(override, "utf8"));
      return { ...base, ...o };
    } catch {
      /* ignore bad override */
    }
  }
  return base;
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
      await loc.click({ timeout: 2000 }).catch(() => {});
      await sleep(400);
      return;
    }
  }
}

async function anyPresent(page: Page, sels: string[]): Promise<boolean> {
  for (const s of sels) if (await page.locator(s).count()) return true;
  return false;
}

/**
 * Generic front-end driver: open engine, type the prompt, wait for the answer to stop changing,
 * extract text + links + visible fan-out queries, screenshot. Engine specifics live in selectors.json.
 */
export async function runInBrowser(page: Page, job: RunJob, cfg: Config, opts: { screenshot?: boolean } = {}): Promise<EngineResult> {
  const meta = ENGINES[job.engine];
  const sel = loadSelectors()[job.engine];
  if (!sel) return { answerText: "", citations: [], fanouts: [], status: "error", error: `no selectors for ${job.engine}` };
  const timeout = cfg.browser.answerTimeoutSec * 1000;

  try {
    if (job.engine === "aimode" || job.engine === "aio") {
      await page.goto(meta.url + encodeURIComponent(job.sentText), { waitUntil: "domcontentloaded", timeout: 45000 });
    } else {
      await page.goto(meta.url, { waitUntil: "domcontentloaded", timeout: 45000 });
      await sleep(1500);
      await dismissConsent(page);
      if (/\/auth\/login|accounts\.google\.com|\/login\b|\/signup\b/.test(page.url()) || (await anyPresent(page, sel.loginWall))) return { answerText: "", citations: [], fanouts: [], status: "blocked", error: `login required on ${meta.name} — run \`getfound login\`` };
      const input = await firstVisible(page, sel.input, 20000);
      if (!input) return { answerText: "", citations: [], fanouts: [], status: "blocked", error: `prompt input not found on ${meta.name} (selectors may be stale, or a captcha/login wall is showing)` };
      await input.click();
      await page.keyboard.type(job.sentText, { delay: 8 });
      await sleep(300);
      const submit = await firstVisible(page, sel.submit, 1500);
      if (submit) await submit.click();
      else await page.keyboard.press("Enter");
    }

    // Wait for answer to appear and stabilise.
    const t0 = Date.now();
    let lastText = "";
    let stableSince = 0;
    let text = "";
    while (Date.now() - t0 < timeout) {
      await sleep(1000);
      const streaming = sel.streaming.length ? await anyPresent(page, sel.streaming) : false;
      text = await readAnswer(page, sel.answer, job.engine);
      if (text && text === lastText && !streaming) {
        if (!stableSince) stableSince = Date.now();
        else if (Date.now() - stableSince > (job.engine === "aimode" || job.engine === "aio" ? 2500 : 4000)) break;
      } else {
        stableSince = 0;
        lastText = text;
      }
    }

    if (job.engine === "aio" && !text) return { answerText: "", citations: [], fanouts: [], status: "empty", error: "no AI Overview shown for this query" };
    if (!text) return { answerText: "", citations: [], fanouts: [], status: "empty", error: `no answer captured on ${meta.name} within ${cfg.browser.answerTimeoutSec}s` };
    if ((await anyPresent(page, sel.loginWall)) || /^(sign (in|up)|log in|continue with google)/i.test(text) || /sign (in|up) (to continue|and repeat)/i.test(text.slice(0, 200)))
      return { answerText: "", citations: [], fanouts: [], status: "blocked", error: `${meta.name} asked for sign-in after the prompt — run \`getfound login\`` };

    const citations = await collectLinks(page, sel.citationLinks, sel.answer);
    const fanouts = await collectFanouts(page, sel.fanouts);

    let screenshotPath: string | undefined;
    if (opts.screenshot !== false) {
      screenshotPath = path.join(screenshotsDir(), `${job.runDate}_${job.engine}_${job.promptId}${job.personaId ? "_" + job.personaId : ""}.png`);
      await page.screenshot({ path: screenshotPath, fullPage: false }).catch(() => (screenshotPath = undefined));
    }
    return { answerText: text, citations, fanouts, status: "ok", screenshotPath };
  } catch (err) {
    return { answerText: "", citations: [], fanouts: [], status: "error", error: (err as Error).message.split("\n")[0] };
  }
}

async function readAnswer(page: Page, sels: string[], engine: EngineId): Promise<string> {
  for (const s of sels) {
    const loc = page.locator(s);
    const n = await loc.count();
    if (!n) continue;
    // Chat UIs: the last assistant message is the answer. Google: concatenate all matching blocks.
    if (engine === "aimode" || engine === "aio") {
      const texts = await loc.allInnerTexts();
      const t = texts.join("\n").trim();
      if (t.length > 40) return t;
    } else {
      const t = (await loc.nth(n - 1).innerText().catch(() => "")).trim();
      if (t) return t;
    }
  }
  return "";
}

async function collectLinks(page: Page, sels: string[], answerSels: string[]): Promise<string[]> {
  const out: string[] = [];
  const tryAdd = (hrefs: string[]) => {
    for (const h of hrefs) if (h && /^https?:/.test(h) && !isEngineOrJunkUrl(h) && !out.includes(h)) out.push(h);
  };
  for (const s of sels) {
    const hrefs = await page.locator(s).evaluateAll((els) => els.map((e) => (e as any).href as string)).catch(() => []);
    tryAdd(hrefs);
    if (out.length) break;
  }
  if (!out.length) {
    // Fallback: any outbound links inside the answer block.
    for (const s of answerSels) {
      const hrefs = await page.locator(`${s} a[href^='http']`).evaluateAll((els) => els.map((e) => (e as any).href as string)).catch(() => []);
      tryAdd(hrefs);
      if (out.length) break;
    }
  }
  return out.map(unwrapRedirect);
}

/** Google/Bing/Perplexity sometimes wrap outbound links in redirectors; unwrap when obvious. */
function unwrapRedirect(u: string): string {
  try {
    const url = new URL(u);
    if (/google\./.test(url.hostname) && url.pathname === "/url") return url.searchParams.get("q") ?? url.searchParams.get("url") ?? u;
    if (url.hostname.endsWith("bing.com") && url.pathname.startsWith("/ck/")) return u;
    return u;
  } catch {
    return u;
  }
}

async function collectFanouts(page: Page, sels: string[]): Promise<string[]> {
  const out: string[] = [];
  for (const s of sels) {
    const texts = await page.locator(s).allInnerTexts().catch(() => []);
    for (const t of texts) {
      const q = t.trim();
      if (q.length > 4 && q.length < 140 && !out.includes(q)) out.push(q);
    }
    if (out.length) break;
  }
  return out.slice(0, 25);
}

export const selectorsFile = () => fileURLToPath(new URL("./selectors.json", import.meta.url));
