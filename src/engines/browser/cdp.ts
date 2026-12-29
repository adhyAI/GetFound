import { spawn, type ChildProcess } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import { chromium, type Browser, type BrowserContext } from "playwright-core";
import type { Config } from "../../config/schema.js";
import { homeDir } from "../../config/load.js";

/**
 * Attach to the user's own Chrome (real binary, dedicated persistent profile) over the Chrome
 * DevTools Protocol. This is what gives us "front-end capture": the same logged-in UI a person sees,
 * with far fewer bot walls than a headless Chromium download.
 */
export interface ChromeSession {
  browser: Browser;
  context: BrowserContext;
  close(): Promise<void>;
  spawned: boolean;
}

export function findChrome(explicit?: string): string {
  if (explicit && fs.existsSync(explicit)) return explicit;
  if (process.env.GETFOUND_CHROME && fs.existsSync(process.env.GETFOUND_CHROME)) return process.env.GETFOUND_CHROME;
  const candidates: string[] = [];
  if (process.platform === "win32") {
    const pf = [process.env["PROGRAMFILES"], process.env["PROGRAMFILES(X86)"], process.env["LOCALAPPDATA"]].filter(Boolean) as string[];
    for (const base of pf) {
      candidates.push(path.join(base, "Google", "Chrome", "Application", "chrome.exe"));
      candidates.push(path.join(base, "Google", "Chrome Beta", "Application", "chrome.exe"));
      candidates.push(path.join(base, "Chromium", "Application", "chrome.exe"));
      candidates.push(path.join(base, "BraveSoftware", "Brave-Browser", "Application", "brave.exe"));
      candidates.push(path.join(base, "Microsoft", "Edge", "Application", "msedge.exe"));
    }
  } else if (process.platform === "darwin") {
    candidates.push(
      "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
      "/Applications/Chromium.app/Contents/MacOS/Chromium",
      "/Applications/Brave Browser.app/Contents/MacOS/Brave Browser",
      "/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge",
    );
  } else {
    candidates.push("/usr/bin/google-chrome", "/usr/bin/google-chrome-stable", "/usr/bin/chromium", "/usr/bin/chromium-browser", "/snap/bin/chromium", "/usr/bin/brave-browser", "/usr/bin/microsoft-edge");
  }
  const hit = candidates.find((c) => fs.existsSync(c));
  if (!hit) throw new Error("Could not find Chrome/Chromium/Brave/Edge. Install Chrome or set browser.executablePath in getfound.config.yaml (or GETFOUND_CHROME env).");
  return hit;
}

export function profileDir(cfg: Config): string {
  const d = cfg.browser.profileDir ?? path.join(homeDir(), "chrome-profile");
  fs.mkdirSync(d, { recursive: true });
  return d;
}

async function cdpAlive(port: number): Promise<boolean> {
  try {
    const r = await fetch(`http://127.0.0.1:${port}/json/version`, { signal: AbortSignal.timeout(1500) });
    return r.ok;
  } catch {
    return false;
  }
}

export async function openChrome(cfg: Config, opts: { headless?: boolean } = {}): Promise<ChromeSession> {
  const port = cfg.browser.cdpPort;
  let child: ChildProcess | undefined;
  let spawned = false;
  if (!(await cdpAlive(port))) {
    const exe = findChrome(cfg.browser.executablePath);
    const args = [
      `--remote-debugging-port=${port}`,
      `--user-data-dir=${profileDir(cfg)}`,
      "--no-first-run",
      "--no-default-browser-check",
      "--disable-background-timer-throttling",
      "--disable-renderer-backgrounding",
      "--disable-features=TranslateUI",
      "--window-size=1280,900",
      "--remote-allow-origins=*",
    ];
    if (opts.headless ?? cfg.browser.headless) args.push("--headless=new");
    child = spawn(exe, args, { detached: process.platform !== "win32", stdio: "ignore" });
    child.unref();
    spawned = true;
    const t0 = Date.now();
    while (!(await cdpAlive(port))) {
      if (Date.now() - t0 > 20000) throw new Error(`Chrome did not open a CDP endpoint on port ${port} within 20s.`);
      await new Promise((r) => setTimeout(r, 300));
    }
  }
  const browser = await chromium.connectOverCDP(`http://127.0.0.1:${port}`, { timeout: 15000 });
  const context = browser.contexts()[0] ?? (await browser.newContext());
  return {
    browser,
    context,
    spawned,
    async close() {
      try {
        await browser.close();
      } catch {
        /* ignore */
      }
      if (spawned && child && !child.killed) {
        try {
          process.platform === "win32" ? spawn("taskkill", ["/pid", String(child.pid), "/T", "/F"], { stdio: "ignore" }) : child.kill();
        } catch {
          /* ignore */
        }
      }
    },
  };
}

export function screenshotsDir(root?: string): string {
  const d = path.join(root ?? process.cwd(), ".getfound", "screenshots");
  fs.mkdirSync(d, { recursive: true });
  return d;
}

export const tmpDir = () => os.tmpdir();
