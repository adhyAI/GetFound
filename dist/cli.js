#!/usr/bin/env node
var __defProp = Object.defineProperty;
var __getOwnPropNames = Object.getOwnPropertyNames;
var __esm = (fn, res) => function __init() {
  return fn && (res = (0, fn[__getOwnPropNames(fn)[0]])(fn = 0)), res;
};
var __export = (target, all) => {
  for (var name in all)
    __defProp(target, name, { get: all[name], enumerable: true });
};

// src/config/schema.ts
import { z } from "zod";
function trackedBrands(cfg) {
  const ex = new Set(cfg.excludeBrands.map((b) => b.toLowerCase()));
  return [cfg.brand, ...cfg.competitors].filter((b) => !ex.has(b.name.toLowerCase()));
}
var ENGINE_IDS, PROMPT_TYPES, BrandSchema, PersonaSchema, TopicSchema, CitationRuleSchema, LensSchema, GtmSchema, ConfigSchema;
var init_schema = __esm({
  "src/config/schema.ts"() {
    "use strict";
    ENGINE_IDS = ["chatgpt", "perplexity", "gemini", "claude", "aimode", "aio"];
    PROMPT_TYPES = ["discovery", "competitor", "validation", "accuracy", "sentiment", "market_perception"];
    BrandSchema = z.object({
      name: z.string().min(1),
      aliases: z.array(z.string()).default([]),
      domains: z.array(z.string()).default([])
    });
    PersonaSchema = z.object({
      id: z.string().min(1),
      name: z.string().min(1),
      /** Short description injected before the prompt, e.g. "I am a CTO at a 50-person fintech startup." Motivations and pain points matter most. */
      description: z.string().min(1).max(600)
    });
    TopicSchema = z.object({
      id: z.string().min(1),
      name: z.string().min(1),
      /** What you want AI to say about you in this topic (attributes). Used by the prompt generator. */
      attributes: z.array(z.string()).default([])
    });
    CitationRuleSchema = z.object({
      /** domain or domain/path prefix, e.g. "g2.com" or "medium.com/@yourbrand" */
      match: z.string().min(1),
      category: z.string().min(1)
    });
    LensSchema = z.object({
      id: z.string().min(1),
      /** Site or section the article is published on, e.g. "blog.acme.com" or "acme.com/guides". */
      site: z.string().default(""),
      /** The reader in one line, e.g. "Owner paying the bill". */
      reader: z.string().min(1),
      /** The one question this lens owns, e.g. "What does it cost and when does it pay back?" */
      question: z.string().min(1),
      /** What the reader leaves with, e.g. "A formula with their own numbers". */
      give: z.string().default("")
    });
    GtmSchema = z.object({
      /** owner = your own product; client/affiliate/partner = you promote someone else's and must disclose it. */
      relationship: z.enum(["owner", "client", "affiliate", "partner", "none"]).default("owner"),
      /** Exact disclosure sentence every piece uses when relationship is not owner. */
      disclosure: z.string().default(""),
      /** Countries the readers are in; publish-check looks up their rules (US, DE, ...). */
      markets: z.array(z.string()).default(["US"]),
      channels: z.object({ main: z.string().default("linkedin"), support: z.string().default("email"), library: z.string().default("blog") }).default({}),
      tracking: z.object({
        /** Sub-id parameter on partner links (PartnerStack: sid1). */
        affiliateParam: z.string().default("sid1"),
        /** Partner/referral link the tracked page link forwards to, if any. */
        affiliateUrl: z.string().default(""),
        /** Name of the signup key event in analytics. */
        signupEvent: z.string().default("signup")
      }).default({}),
      /** Readers the editorial desk writes for. Default: the brand site and the first persona. */
      lenses: z.array(LensSchema).default([]),
      /** Paths to voice cards (Markdown) for idea-to-post. */
      voiceCards: z.array(z.string()).default([]),
      /** The brand's recurring video/story structure, if it has one (see gtm-scene-finder). */
      signatureFormat: z.string().default(""),
      publishing: z.object({ repo: z.string().default(""), cms: z.string().default(""), branchPrefix: z.string().default("content/") }).default({}),
      /** Words the brand never uses, from creative-strategy's brand card. */
      neverSay: z.array(z.string()).default([])
    });
    ConfigSchema = z.object({
      version: z.literal(1).default(1),
      category: z.string().min(1).describe("Market category, e.g. 'project management software for agencies'"),
      brand: BrandSchema,
      competitors: z.array(BrandSchema).default([]),
      /** Brands to exclude from every calculation (Profound's "blacklist"). */
      excludeBrands: z.array(z.string()).default([]),
      topics: z.array(TopicSchema).min(1),
      personas: z.array(PersonaSchema).max(3).default([]),
      regions: z.array(z.string()).min(1).default(["US"]),
      language: z.string().default("en"),
      engines: z.array(z.enum(ENGINE_IDS)).min(1).default(["chatgpt", "perplexity", "gemini", "claude"]),
      citationRules: z.array(CitationRuleSchema).default([]),
      llm: z.object({
        model: z.string().default("claude-sonnet-5-6"),
        fastModel: z.string().default("claude-haiku-5-5")
      }).default({}),
      browser: z.object({
        /** Path to a Chrome/Chromium/Edge binary. Auto-detected if omitted. */
        executablePath: z.string().optional(),
        /** Dedicated persistent profile directory. Defaults to ~/.getfound/chrome-profile */
        profileDir: z.string().optional(),
        cdpPort: z.number().int().default(9333),
        headless: z.boolean().default(false),
        /** Seconds to wait for an answer to finish streaming. */
        answerTimeoutSec: z.number().default(90)
      }).default({}),
      gtm: GtmSchema.default({})
    });
  }
});

// src/config/load.ts
import fs from "fs";
import path from "path";
import os from "os";
import YAML from "yaml";
function projectRoot(cwd = process.env.GETFOUND_ROOT || process.cwd()) {
  let dir = cwd;
  for (; ; ) {
    if (fs.existsSync(path.join(dir, CONFIG_FILE))) return dir;
    const parent = path.dirname(dir);
    if (parent === dir) return cwd;
    dir = parent;
  }
}
function configPath(root = projectRoot()) {
  return path.join(root, CONFIG_FILE);
}
function dataDir(root = projectRoot()) {
  const d2 = path.join(root, DATA_DIR);
  fs.mkdirSync(d2, { recursive: true });
  return d2;
}
function homeDir() {
  const d2 = path.join(os.homedir(), ".getfound");
  fs.mkdirSync(d2, { recursive: true });
  return d2;
}
function loadConfig(root = projectRoot()) {
  const p = configPath(root);
  if (!fs.existsSync(p)) {
    throw new Error(`No ${CONFIG_FILE} found in ${root}. Run \`getfound init\` first.`);
  }
  const raw = YAML.parse(fs.readFileSync(p, "utf8"));
  const parsed = ConfigSchema.safeParse(raw);
  if (!parsed.success) {
    const issues = parsed.error.issues.map((i) => `  - ${i.path.join(".") || "(root)"}: ${i.message}`).join("\n");
    throw new Error(`Invalid ${CONFIG_FILE}:
${issues}`);
  }
  return parsed.data;
}
function saveConfig(cfg, root = projectRoot()) {
  const p = configPath(root);
  const header = `# GetFound configuration \u2014 https://github.com/adhyAI/GetFound
# Edit freely. Changing topics/tags/brands re-maps stored answers at read time (history is never rewritten).
`;
  fs.writeFileSync(p, header + YAML.stringify(cfg), "utf8");
  return p;
}
function configExists(root = process.env.GETFOUND_ROOT || process.cwd()) {
  return fs.existsSync(path.join(root, CONFIG_FILE));
}
var CONFIG_FILE, DATA_DIR;
var init_load = __esm({
  "src/config/load.ts"() {
    "use strict";
    init_schema();
    CONFIG_FILE = "getfound.config.yaml";
    DATA_DIR = ".getfound";
  }
});

// src/engines/browser/cdp.ts
import { spawn } from "child_process";
import fs2 from "fs";
import path3 from "path";
import os2 from "os";
import { chromium } from "playwright-core";
function findChrome(explicit) {
  if (explicit && fs2.existsSync(explicit)) return explicit;
  if (process.env.GETFOUND_CHROME && fs2.existsSync(process.env.GETFOUND_CHROME)) return process.env.GETFOUND_CHROME;
  const candidates = [];
  if (process.platform === "win32") {
    const pf = [process.env["PROGRAMFILES"], process.env["PROGRAMFILES(X86)"], process.env["LOCALAPPDATA"]].filter(Boolean);
    for (const base of pf) {
      candidates.push(path3.join(base, "Google", "Chrome", "Application", "chrome.exe"));
      candidates.push(path3.join(base, "Google", "Chrome Beta", "Application", "chrome.exe"));
      candidates.push(path3.join(base, "Chromium", "Application", "chrome.exe"));
      candidates.push(path3.join(base, "BraveSoftware", "Brave-Browser", "Application", "brave.exe"));
      candidates.push(path3.join(base, "Microsoft", "Edge", "Application", "msedge.exe"));
    }
  } else if (process.platform === "darwin") {
    candidates.push(
      "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
      "/Applications/Chromium.app/Contents/MacOS/Chromium",
      "/Applications/Brave Browser.app/Contents/MacOS/Brave Browser",
      "/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge"
    );
  } else {
    candidates.push("/usr/bin/google-chrome", "/usr/bin/google-chrome-stable", "/usr/bin/chromium", "/usr/bin/chromium-browser", "/snap/bin/chromium", "/usr/bin/brave-browser", "/usr/bin/microsoft-edge");
  }
  const hit = candidates.find((c) => fs2.existsSync(c));
  if (!hit) throw new Error("Could not find Chrome/Chromium/Brave/Edge. Install Chrome or set browser.executablePath in getfound.config.yaml (or GETFOUND_CHROME env).");
  return hit;
}
function profileDir(cfg) {
  const d2 = cfg.browser.profileDir ?? path3.join(homeDir(), "chrome-profile");
  fs2.mkdirSync(d2, { recursive: true });
  return d2;
}
async function cdpAlive(port) {
  try {
    const r = await fetch(`http://127.0.0.1:${port}/json/version`, { signal: AbortSignal.timeout(1500) });
    return r.ok;
  } catch {
    return false;
  }
}
async function openChrome(cfg, opts = {}) {
  const port = cfg.browser.cdpPort;
  let child;
  let spawned = false;
  if (!await cdpAlive(port)) {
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
      "--remote-allow-origins=*"
    ];
    if (opts.headless ?? cfg.browser.headless) args.push("--headless=new");
    child = spawn(exe, args, { detached: process.platform !== "win32", stdio: "ignore" });
    child.unref();
    spawned = true;
    const t0 = Date.now();
    while (!await cdpAlive(port)) {
      if (Date.now() - t0 > 2e4) throw new Error(`Chrome did not open a CDP endpoint on port ${port} within 20s.`);
      await new Promise((r) => setTimeout(r, 300));
    }
  }
  const browser = await chromium.connectOverCDP(`http://127.0.0.1:${port}`, { timeout: 15e3 });
  const context = browser.contexts()[0] ?? await browser.newContext();
  return {
    browser,
    context,
    spawned,
    async close() {
      try {
        await browser.close();
      } catch {
      }
      if (spawned && child && !child.killed) {
        try {
          process.platform === "win32" ? spawn("taskkill", ["/pid", String(child.pid), "/T", "/F"], { stdio: "ignore" }) : child.kill();
        } catch {
        }
      }
    }
  };
}
function screenshotsDir(root) {
  const d2 = path3.join(root ?? process.cwd(), ".getfound", "screenshots");
  fs2.mkdirSync(d2, { recursive: true });
  return d2;
}
var init_cdp = __esm({
  "src/engines/browser/cdp.ts"() {
    "use strict";
    init_load();
  }
});

// src/gtm/html.ts
var html_exports = {};
__export(html_exports, {
  Robots: () => Robots,
  UA: () => UA,
  bareHost: () => bareHost,
  decodeEntities: () => decodeEntities,
  httpFetcher: () => httpFetcher,
  mapLimit: () => mapLimit,
  parsePage: () => parsePage,
  safeUrl: () => safeUrl
});
function decodeEntities(s) {
  return s.replace(/&nbsp;/g, " ").replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&#39;|&apos;/g, "'").replace(/&#x([0-9a-f]+);/gi, (_, h) => String.fromCodePoint(parseInt(h, 16))).replace(/&#(\d+);/g, (_, d2) => String.fromCodePoint(Number(d2)));
}
function parseAttrs(raw) {
  const out = {};
  const re = /([\w:-]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'>]+)))?/g;
  let m;
  while (m = re.exec(raw)) out[m[1].toLowerCase()] = decodeEntities(m[2] ?? m[3] ?? m[4] ?? "");
  return out;
}
function bareHost(host) {
  return host.replace(/^www\./, "").toLowerCase();
}
function parsePage(html, baseUrl) {
  const info = {
    title: "",
    description: "",
    canonical: "",
    robotsMeta: "",
    h1: 0,
    h2: 0,
    headings: [],
    tables: 0,
    images: 0,
    imagesWithoutAlt: 0,
    links: [],
    jsonLdTypes: [],
    invalidJsonLd: false,
    dated: /datePublished|dateModified|<time[\s>]/i.test(html),
    author: /"author"\s*:\s*[[{]|rel=["']author["']|class=["'][^"']*\bauthor\b/i.test(html),
    text: "",
    words: 0
  };
  const base = baseUrl ? safeUrl(baseUrl) : null;
  const re = /<!--[\s\S]*?-->|<!\[CDATA\[[\s\S]*?\]\]>|<!DOCTYPE[^>]*>|<(\/?)([a-zA-Z][\w:-]*)([^>]*)>|([^<]+)/g;
  let m;
  const skipStack = [];
  let inTitle = false;
  let heading = null;
  let link = null;
  let text = "";
  const addText = (t) => {
    if (skipStack.length) return;
    text += t;
    if (heading) heading.text += t;
    else if (info.headings.length) info.headings[info.headings.length - 1].body += t;
    if (link) link.text += t;
  };
  while (m = re.exec(html)) {
    if (m[4] !== void 0) {
      if (inTitle && !skipStack.length) info.title += decodeEntities(m[4]);
      else addText(decodeEntities(m[4]));
      continue;
    }
    if (m[2] === void 0) continue;
    const closing = m[1] === "/";
    const tag = m[2].toLowerCase();
    const attrs = closing ? {} : parseAttrs(m[3] || "");
    if (!closing && RAW.has(tag) && !/\/\s*$/.test(m[3] || "")) {
      const end = html.toLowerCase().indexOf(`</${tag}`, re.lastIndex);
      const inner = end === -1 ? "" : html.slice(re.lastIndex, end);
      if (tag === "script" && /ld\+json/i.test(attrs.type || "")) {
        try {
          const j = JSON.parse(inner.trim());
          const nodes = [].concat(j["@graph"] ?? j);
          for (const n of nodes) info.jsonLdTypes.push([].concat(n?.["@type"] ?? "untyped").join("/"));
        } catch {
          info.invalidJsonLd = true;
        }
      }
      re.lastIndex = end === -1 ? html.length : end;
      continue;
    }
    if (closing) {
      if (tag === "title") inTitle = false;
      if (skipStack.length && skipStack[skipStack.length - 1] === tag) {
        skipStack.pop();
        continue;
      }
      if (skipStack.length) continue;
      if (heading && tag === `h${heading.level}`) heading = null;
      if (tag === "a" && link) {
        link.text = link.text.replace(/\s+/g, " ").trim();
        info.links.push(link);
        link = null;
      }
      if (BLOCK.has(tag)) addText("\n");
      continue;
    }
    if (tag === "title" && !skipStack.length) inTitle = true;
    else if (tag === "meta") {
      const key = (attrs.name || attrs.property || "").toLowerCase();
      if (key === "description" && !info.description) info.description = attrs.content || "";
      if (key === "robots") info.robotsMeta = attrs.content || "";
    } else if (tag === "link" && /(^|\s)canonical(\s|$)/i.test(attrs.rel || "")) info.canonical = attrs.href || "";
    if (SKIP.has(tag)) {
      skipStack.push(tag);
      continue;
    }
    if (skipStack.length) continue;
    if (/^h[1-3]$/.test(tag)) {
      heading = { level: Number(tag[1]), text: "", body: "" };
      info.headings.push(heading);
      if (tag === "h1") info.h1++;
      if (tag === "h2") info.h2++;
    } else if (tag === "table") info.tables++;
    else if (tag === "img") {
      info.images++;
      if (!("alt" in attrs)) info.imagesWithoutAlt++;
    } else if (tag === "a" && attrs.href) {
      const href = attrs.href.trim();
      if (!/^(#|javascript:|mailto:|tel:)/i.test(href)) {
        const abs = base ? safeUrl(href, base.href) : safeUrl(href);
        link = { href: abs?.href ?? href, text: "", internal: !!(abs && base && bareHost(abs.host) === bareHost(base.host)) };
      }
    }
    if (BLOCK.has(tag) && tag !== "br") addText("\n");
    if (tag === "br") addText("\n");
  }
  info.title = info.title.replace(/\s+/g, " ").trim();
  for (const h of info.headings) {
    h.text = h.text.replace(/\s+/g, " ").trim();
    h.body = h.body.replace(/[ \t]+/g, " ").replace(/\n\s*\n+/g, "\n").trim();
  }
  info.text = text.replace(/[ \t]+/g, " ").replace(/\n\s*\n+/g, "\n").trim();
  info.words = info.text ? info.text.split(/\s+/).length : 0;
  return info;
}
function safeUrl(u, base) {
  try {
    return new URL(u, base);
  } catch {
    return null;
  }
}
function matchRule(rule, path8) {
  const esc = rule.replace(/[.+?^${}()|[\]\\]/g, "\\$&").replace(/\*/g, ".*");
  return new RegExp("^" + esc.replace(/\\\$$/, "$")).test(path8);
}
async function mapLimit(items, limit, fn) {
  const out = new Array(items.length);
  let next = 0;
  await Promise.all(
    Array.from({ length: Math.min(limit, items.length) }, async () => {
      while (next < items.length) {
        const i = next++;
        out[i] = await fn(items[i], i);
      }
    })
  );
  return out;
}
var RAW, SKIP, BLOCK, Robots, UA, httpFetcher;
var init_html = __esm({
  "src/gtm/html.ts"() {
    "use strict";
    RAW = /* @__PURE__ */ new Set(["script", "style", "noscript", "template", "svg"]);
    SKIP = /* @__PURE__ */ new Set(["nav", "footer", "header"]);
    BLOCK = /* @__PURE__ */ new Set(["p", "li", "td", "th", "div", "section", "article", "table", "figcaption", "dd", "dt", "br", "tr", "h1", "h2", "h3", "h4", "h5", "h6", "blockquote", "pre"]);
    Robots = class {
      groups = [];
      constructor(text) {
        let cur = null;
        let lastWasAgent = false;
        for (const raw of text.split(/\r?\n/)) {
          const line = raw.replace(/#.*$/, "").trim();
          if (!line) continue;
          const i = line.indexOf(":");
          if (i === -1) continue;
          const key = line.slice(0, i).trim().toLowerCase();
          const val = line.slice(i + 1).trim();
          if (key === "user-agent") {
            if (!cur || !lastWasAgent) {
              cur = { agents: [], rules: [] };
              this.groups.push(cur);
            }
            cur.agents.push(val.toLowerCase());
            lastWasAgent = true;
          } else if ((key === "allow" || key === "disallow") && cur) {
            cur.rules.push({ allow: key === "allow", path: val });
            lastWasAgent = false;
          } else lastWasAgent = false;
        }
      }
      canFetch(agent, path8) {
        const a = agent.toLowerCase();
        let group = this.groups.filter((g) => g.agents.some((n) => n !== "*" && a.includes(n))).sort((x, y) => Math.max(...y.agents.map((s) => s.length)) - Math.max(...x.agents.map((s) => s.length)))[0];
        if (!group) group = this.groups.find((g) => g.agents.includes("*"));
        if (!group) return true;
        let best = null;
        for (const r of group.rules) {
          if (!r.path) continue;
          if (matchRule(r.path, path8) && (!best || r.path.length > best.path.length || r.path.length === best.path.length && r.allow)) best = r;
        }
        return best ? best.allow : true;
      }
    };
    UA = "Mozilla/5.0 (compatible; GetFound/0.2; +https://github.com/adhyAI/GetFound)";
    httpFetcher = async (url) => {
      try {
        const r = await fetch(url, { redirect: "follow", headers: { "user-agent": UA, accept: "text/html,application/xml,text/plain,*/*" }, signal: AbortSignal.timeout(3e4) });
        return { status: r.status, url: r.url, redirected: r.redirected || r.url !== url, xRobots: r.headers.get("x-robots-tag") || "", body: await r.text() };
      } catch (e) {
        return { status: 0, url, redirected: false, xRobots: "", body: "", error: e instanceof Error ? e.message : String(e) };
      }
    };
  }
});

// src/gtm/render.ts
var render_exports = {};
__export(render_exports, {
  renderedFetcher: () => renderedFetcher
});
async function renderedFetcher(cfg) {
  const session = await openChrome(cfg, { headless: true });
  const page = await session.context.newPage();
  let chain = Promise.resolve();
  const fetch2 = (url) => {
    if (/robots\.txt$|\.xml(\?|$)|\.txt(\?|$)/i.test(url)) return httpFetcher(url);
    const run = async () => {
      try {
        const resp = await page.goto(url, { waitUntil: "networkidle", timeout: 45e3 }).catch(() => page.goto(url, { waitUntil: "domcontentloaded", timeout: 2e4 }));
        await page.waitForTimeout(400);
        return { status: resp?.status() ?? 0, url: page.url(), redirected: page.url() !== url, xRobots: resp?.headers()["x-robots-tag"] ?? "", body: await page.content() };
      } catch (e) {
        return { status: 0, url, redirected: false, xRobots: "", body: "", error: e instanceof Error ? e.message : String(e) };
      }
    };
    const p = chain.then(run, run);
    chain = p.catch(() => {
    });
    return p;
  };
  return {
    fetch: fetch2,
    close: async () => {
      await page.close().catch(() => {
      });
      await session.close();
    }
  };
}
var init_render = __esm({
  "src/gtm/render.ts"() {
    "use strict";
    init_cdp();
    init_html();
  }
});

// src/cli.ts
init_schema();
init_load();
import fs6 from "fs";
import path7 from "path";
import { createInterface } from "readline/promises";
import { Command } from "commander";
import pc3 from "picocolors";
import YAML2 from "yaml";

// src/db/db.ts
init_load();
import path2 from "path";

// src/db/schema.ts
var SCHEMA_SQL = `PRAGMA journal_mode = WAL;
PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS meta (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS config_versions (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  yaml TEXT NOT NULL,
  note TEXT
);

-- Prompt text is what was actually sent; topic/type/intent/tags are read from here but
-- re-mapped from config at query time when the prompt still exists in the library.
CREATE TABLE IF NOT EXISTS prompts (
  id TEXT PRIMARY KEY,                 -- stable id, e.g. p_8f3a2c
  topic_id TEXT NOT NULL,
  text TEXT NOT NULL,
  type TEXT NOT NULL,                  -- discovery|competitor|validation|accuracy|sentiment|market_perception
  intent TEXT NOT NULL,                -- commercial|informational
  tags TEXT NOT NULL DEFAULT '[]',     -- JSON array
  active INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS executions (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  prompt_id TEXT NOT NULL REFERENCES prompts(id),
  engine TEXT NOT NULL,
  region TEXT NOT NULL DEFAULT 'US',
  persona_id TEXT NOT NULL DEFAULT '',  -- '' = no persona (baseline)
  run_date TEXT NOT NULL,               -- YYYY-MM-DD in America/New_York (Profound counts days in ET)
  driver TEXT NOT NULL,                 -- cdp|claude-in-chrome|api|manual
  model TEXT,                           -- model label if known
  status TEXT NOT NULL DEFAULT 'ok',    -- ok|error|blocked|empty
  answer_text TEXT NOT NULL DEFAULT '',
  answer_html TEXT,
  screenshot_path TEXT,
  fanouts TEXT NOT NULL DEFAULT '[]',   -- JSON array of search queries the engine exposed
  error TEXT,
  duration_ms INTEGER,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  UNIQUE (prompt_id, engine, region, persona_id, run_date)
);
CREATE INDEX IF NOT EXISTS ix_exec_date ON executions(run_date);
CREATE INDEX IF NOT EXISTS ix_exec_prompt ON executions(prompt_id);

-- Derived tables below are recomputable from executions + config (getfound reanalyze).
CREATE TABLE IF NOT EXISTS mentions (
  execution_id INTEGER NOT NULL REFERENCES executions(id) ON DELETE CASCADE,
  brand TEXT NOT NULL,                  -- canonical brand name
  position INTEGER NOT NULL,            -- 1 = first brand mentioned
  tracked INTEGER NOT NULL DEFAULT 1,   -- 1 = in config; 0 = discovered (unmapped) brand
  PRIMARY KEY (execution_id, brand)
);

CREATE TABLE IF NOT EXISTS citations (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  execution_id INTEGER NOT NULL REFERENCES executions(id) ON DELETE CASCADE,
  url TEXT NOT NULL,
  domain TEXT NOT NULL,
  category TEXT NOT NULL,
  position INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS ix_cit_exec ON citations(execution_id);
CREATE INDEX IF NOT EXISTS ix_cit_domain ON citations(domain);

CREATE TABLE IF NOT EXISTS claims (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  execution_id INTEGER NOT NULL REFERENCES executions(id) ON DELETE CASCADE,
  brand TEXT NOT NULL,
  text TEXT NOT NULL,
  polarity TEXT NOT NULL,               -- positive|negative
  theme TEXT NOT NULL DEFAULT ''
);
CREATE INDEX IF NOT EXISTS ix_claims_exec ON claims(execution_id);

-- Brand names seen in answers that are not in config (Profound "Unmapped"/"Suggestions").
CREATE TABLE IF NOT EXISTS unmapped_brands (
  name TEXT PRIMARY KEY,
  seen INTEGER NOT NULL DEFAULT 1,
  last_seen TEXT NOT NULL DEFAULT (datetime('now'))
);

-- Growth log: the shared memory of the GTM skills. One row per decision, piece, test, question,
-- article, visibility reading, link ask, event or lesson. Rows are added, never overwritten.
CREATE TABLE IF NOT EXISTS gtm_log (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  tab TEXT NOT NULL,                    -- products|content|tests|questions|articles|visibility|links|events|lessons
  data TEXT NOT NULL,                   -- JSON object
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS ix_log_tab ON gtm_log(tab);

-- Editorial desk: articles waiting for the owner. Only the owner sets 'approved'.
CREATE TABLE IF NOT EXISTS desk_articles (
  id TEXT PRIMARY KEY,
  status TEXT NOT NULL DEFAULT 'review', -- review|approved|changes|dropped|published
  title TEXT NOT NULL DEFAULT '',
  reader TEXT NOT NULL DEFAULT '',
  note TEXT NOT NULL DEFAULT '',
  url TEXT NOT NULL DEFAULT '',
  data TEXT NOT NULL,                   -- full article JSON (see gtm-editorial-desk/references/article-format.md)
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);
`;

// src/db/db.ts
var { DatabaseSync } = process.getBuiltinModule("node:sqlite");
function openDb(root) {
  const file = path2.join(dataDir(root), "getfound.db");
  const db2 = new DatabaseSync(file);
  db2.exec(SCHEMA_SQL);
  return db2;
}
function todayET(d2 = /* @__PURE__ */ new Date()) {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "America/New_York", year: "numeric", month: "2-digit", day: "2-digit" }).format(d2);
}
function daysAgoET(n) {
  const d2 = /* @__PURE__ */ new Date();
  d2.setUTCDate(d2.getUTCDate() - n);
  return todayET(d2);
}
function sinceToDate(since, fallbackDays = 30) {
  if (!since) return daysAgoET(fallbackDays);
  if (/^\d{4}-\d{2}-\d{2}$/.test(since)) return since;
  const m = /^(\d+)([dw])$/.exec(since);
  if (!m) throw new Error(`Bad --since value "${since}". Use 7d, 4w or YYYY-MM-DD.`);
  const n = Number(m[1]) * (m[2] === "w" ? 7 : 1);
  return daysAgoET(n);
}

// src/llm/client.ts
import { spawnSync } from "child_process";
import Anthropic from "@anthropic-ai/sdk";
async function askClaude(prompt, opts) {
  const text = process.env.ANTHROPIC_API_KEY ? await viaSdk(prompt, opts) : viaCli(prompt, opts);
  return opts.json ? stripFences(text) : text;
}
async function askClaudeJson(prompt, opts) {
  const raw = await askClaude(prompt, { ...opts, json: true });
  try {
    return JSON.parse(raw);
  } catch {
    const m = raw.match(/[\[{][\s\S]*[\]}]/);
    if (m) return JSON.parse(m[0]);
    throw new Error(`Claude did not return JSON:
${raw.slice(0, 500)}`);
  }
}
async function viaSdk(prompt, opts) {
  const client = new Anthropic();
  const res = await client.messages.create({
    model: opts.model,
    max_tokens: opts.maxTokens ?? 4096,
    system: opts.system,
    messages: [{ role: "user", content: prompt }]
  });
  return res.content.filter((b) => b.type === "text").map((b) => b.text).join("");
}
function viaCli(prompt, opts) {
  const args = ["-p", "--output-format", "text", "--model", opts.model];
  if (opts.system) args.push("--system-prompt", opts.system);
  const cmd = process.platform === "win32" ? "claude.cmd" : "claude";
  const r = spawnSync(cmd, args, { input: prompt, encoding: "utf8", maxBuffer: 64 * 1024 * 1024, shell: process.platform === "win32" });
  if (r.error) {
    throw new Error(
      `Could not run the \`claude\` CLI (${r.error.message}). Either install Claude Code (npm i -g @anthropic-ai/claude-code) or set ANTHROPIC_API_KEY.`
    );
  }
  if (r.status !== 0) throw new Error(`claude -p failed (exit ${r.status}): ${r.stderr?.slice(0, 500)}`);
  return r.stdout.trim();
}
function stripFences(s) {
  return s.trim().replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/, "").trim();
}
function llmAvailable() {
  if (process.env.ANTHROPIC_API_KEY) return { ok: true, via: "api" };
  const cmd = process.platform === "win32" ? "claude.cmd" : "claude";
  const r = spawnSync(cmd, ["--version"], { encoding: "utf8", shell: process.platform === "win32" });
  return r.status === 0 ? { ok: true, via: "cli" } : { ok: false, via: "none" };
}

// src/prompts/validate.ts
init_schema();
var TRIGGER_WORDS = [
  "tool",
  "tools",
  "software",
  "platform",
  "platforms",
  "provider",
  "providers",
  "solution",
  "solutions",
  "service",
  "services",
  "app",
  "apps",
  "vendor",
  "vendors",
  "company",
  "companies",
  "brand",
  "brands",
  "product",
  "products",
  "agency",
  "agencies",
  "alternative",
  "alternatives",
  "option",
  "options",
  "best",
  "top"
];
var INTENT_BY_TYPE = {
  discovery: "commercial",
  competitor: "commercial",
  validation: "commercial",
  accuracy: "informational",
  sentiment: "informational",
  market_perception: "informational"
};
function defaultIntent(type) {
  return INTENT_BY_TYPE[type];
}
function mentionsAny(text, names) {
  const t = text.toLowerCase();
  return names.filter((n) => n && t.includes(n.toLowerCase()));
}
function validatePrompt(p, cfg) {
  const issues = [];
  const self = [cfg.brand.name, ...cfg.brand.aliases];
  const comps = cfg.competitors.flatMap((c) => [c.name, ...c.aliases]);
  const selfHit = mentionsAny(p.text, self);
  const compHit = mentionsAny(p.text, comps);
  const words = p.text.toLowerCase().split(/\W+/);
  const hasTrigger = words.some((w) => TRIGGER_WORDS.includes(w));
  if (!PROMPT_TYPES.includes(p.type)) issues.push({ level: "error", message: `unknown type "${p.type}"` });
  if (p.text.trim().split(/\s+/).length < 4) issues.push({ level: "warn", message: "very short \u2014 write a full natural question, not keywords" });
  if (!/[?]\s*$/.test(p.text.trim()) && !/^(recommend|compare|list|suggest|give|tell|explain|what|which|how|is|does|do|can|should|who)/i.test(p.text.trim()))
    issues.push({ level: "warn", message: "does not read like a question a real user would type" });
  switch (p.type) {
    case "discovery":
      if (selfHit.length) issues.push({ level: "error", message: `discovery prompt must not name your brand (found "${selfHit[0]}")` });
      if (compHit.length) issues.push({ level: "error", message: `discovery prompt must not name a competitor (found "${compHit[0]}")` });
      if (!hasTrigger) issues.push({ level: "warn", message: "no trigger word (tool/software/platform/provider/solution\u2026) \u2014 may return no brands and look like invisibility" });
      if (p.intent !== "commercial") issues.push({ level: "warn", message: "discovery prompts are normally commercial intent" });
      break;
    case "competitor":
      if (!selfHit.length) issues.push({ level: "error", message: "competitor prompt must name your brand" });
      if (!compHit.length) issues.push({ level: "error", message: "competitor prompt must name at least one competitor" });
      if (!/recommend|which (one|should)|better|choose|pick/i.test(p.text)) issues.push({ level: "warn", message: 'ask explicitly for a recommendation ("which would you recommend?")' });
      break;
    case "validation":
      if (!selfHit.length) issues.push({ level: "error", message: "validation prompt must name your brand" });
      if (!/^(does|do|can|is|are|will|has|have)\b/i.test(p.text.trim())) issues.push({ level: "warn", message: 'validation prompts should be yes/no about one capability ("Does X support Y?")' });
      break;
    case "accuracy":
      if (!selfHit.length) issues.push({ level: "error", message: "accuracy prompt must name your brand" });
      break;
    case "sentiment":
      if (!selfHit.length) issues.push({ level: "error", message: "sentiment prompt must name your brand" });
      if (!/pros|cons|strength|weakness|like|dislike|review|complain|good|bad|downside/i.test(p.text)) issues.push({ level: "warn", message: "ask for pros and cons / strengths and weaknesses so claims can be labeled" });
      break;
    case "market_perception":
      if (selfHit.length || compHit.length) issues.push({ level: "error", message: 'market perception prompt must not name any brand ("Name your brand and it stops being market perception")' });
      break;
  }
  if (/\b(why is .* the best|isn't .* the best|the leading|the #1)\b/i.test(p.text)) issues.push({ level: "warn", message: "biased wording \u2014 leads the answer toward what you hope to see" });
  if (!cfg.topics.some((t) => t.id === p.topicId)) issues.push({ level: "error", message: `unknown topic "${p.topicId}"` });
  return issues;
}
function promptId(text, topicId) {
  let h = 2166136261;
  const s = `${topicId}|${text.trim().toLowerCase()}`;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619) >>> 0;
  }
  return `p_${h.toString(16).padStart(8, "0")}`;
}

// src/prompts/generate.ts
var SIX_TYPES = `
You are building an AEO (Answer Engine Optimization) prompt library \u2014 the set of questions real buyers type into ChatGPT, Perplexity, Gemini and Google AI Mode. Each prompt is one of six types, and each type has a bar it must clear:

1. discovery \u2014 commercial exploration. Must NOT name any brand. Must include a trigger word (tool, software, platform, provider, solution, service, app, vendor, agency\u2026). Should return a list. e.g. "What are the best project management tools for a small agency?"
2. competitor \u2014 head to head. Names THE BRAND and ONE competitor, gives a use case, asks explicitly for a recommendation. e.g. "Asana or Monday for a ten-person agency? Which would you recommend?"
3. validation \u2014 yes/no about ONE capability of THE BRAND. e.g. "Does Asana integrate with QuickBooks?"
4. accuracy \u2014 a fact about THE BRAND that can be checked against its own site (pricing, limits, locations, founding year). e.g. "How much does Asana cost per month?"
5. sentiment \u2014 asks for pros and cons / strengths and weaknesses of THE BRAND, ideally by attribute. e.g. "What are the pros and cons of Asana for agencies?"
6. market_perception \u2014 how the category is framed. Must NOT name any brand. e.g. "How should a small agency evaluate project management tools?"

Rules: write the way a real person types (full natural questions, varied phrasing, not keywords). Avoid biased wording that leads toward the brand. Use the topic's attributes to vary angle. Spread across types roughly: 4 discovery, 1 competitor, 1 validation, 1 accuracy, 1 sentiment, 2 market_perception per 10 prompts.`;
async function generatePrompts(cfg, opts) {
  const topics = cfg.topics.filter((t) => !opts.topicIds || opts.topicIds.includes(t.id));
  const out = [];
  for (const topic of topics) {
    const prompt = `${SIX_TYPES}

Category: ${cfg.category}
Brand: ${cfg.brand.name}${cfg.brand.aliases.length ? ` (aliases: ${cfg.brand.aliases.join(", ")})` : ""}
Competitors: ${cfg.competitors.map((c) => c.name).join(", ") || "(none configured \u2014 skip competitor type)"}
Topic: ${topic.name}
Attributes we want AI to associate with the brand in this topic: ${topic.attributes.join("; ") || "(none given)"}
Language: ${cfg.language}
${opts.types ? `Only generate these types: ${opts.types.join(", ")}` : ""}

Generate exactly ${opts.perTopic} prompts for this topic. Return ONLY a JSON array of objects: {"text": string, "type": one of the six type ids}.`;
    const items = await askClaudeJson(prompt, { model: cfg.llm.model, maxTokens: 4e3 });
    for (const it of items) {
      if (!it?.text || !it?.type) continue;
      out.push({ text: it.text.trim(), type: it.type, intent: defaultIntent(it.type), topicId: topic.id, tags: [`intent:${defaultIntent(it.type)}`, `type:${it.type}`] });
    }
  }
  return out;
}

// src/prompts/store.ts
function upsertPrompts(db2, drafts) {
  const ins = db2.prepare(
    `INSERT INTO prompts (id, topic_id, text, type, intent, tags) VALUES (?, ?, ?, ?, ?, ?)
     ON CONFLICT(id) DO UPDATE SET type = excluded.type, intent = excluded.intent, tags = excluded.tags, active = 1`
  );
  const exists = db2.prepare(`SELECT 1 FROM prompts WHERE id = ?`);
  let added = 0, existing = 0;
  for (const d2 of drafts) {
    const id = promptId(d2.text, d2.topicId);
    if (exists.get(id)) existing++;
    else added++;
    ins.run(id, d2.topicId, d2.text, d2.type, d2.intent, JSON.stringify(d2.tags ?? []));
  }
  return { added, existing };
}
function listPrompts(db2, filter = {}) {
  const rows = db2.prepare(`SELECT * FROM prompts ORDER BY topic_id, type, created_at`).all();
  return rows.map((r) => ({ ...r, tags: JSON.parse(r.tags), active: !!r.active })).filter((r) => filter.activeOnly ?? true ? r.active : true).filter((r) => !filter.topicId || r.topic_id === filter.topicId).filter((r) => !filter.type || r.type === filter.type).filter((r) => !filter.tag || r.tags.includes(filter.tag));
}
function setPromptActive(db2, id, active) {
  db2.prepare(`UPDATE prompts SET active = ? WHERE id = ?`).run(active ? 1 : 0, id);
}
function parsePromptsCsv(csv, defaultType = "discovery") {
  const lines = csv.split(/\r?\n/).filter((l) => l.trim());
  if (!lines.length) return [];
  const header = splitCsv(lines[0]).map((h) => h.trim().toLowerCase());
  const ix = (n) => header.indexOf(n);
  const out = [];
  for (const line of lines.slice(1)) {
    const c = splitCsv(line);
    const text = c[ix("prompt")] ?? c[1];
    const topicId = c[ix("topic")] ?? c[0];
    if (!text || !topicId) continue;
    const type = (c[ix("type")] || defaultType).trim();
    const tags = (c[ix("tags")] || "").split(";").map((t) => t.trim()).filter(Boolean);
    const intentTag = tags.find((t) => t.startsWith("intent:"));
    const intent = intentTag?.split(":")[1] || (["discovery", "competitor", "validation"].includes(type) ? "commercial" : "informational");
    out.push({ text: text.trim(), topicId: topicId.trim(), type, intent, tags: [.../* @__PURE__ */ new Set([`intent:${intent}`, `type:${type}`, ...tags])] });
  }
  return out;
}
function splitCsv(line) {
  const out = [];
  let cur = "", q = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      if (q && line[i + 1] === '"') {
        cur += '"';
        i++;
      } else q = !q;
    } else if (ch === "," && !q) {
      out.push(cur);
      cur = "";
    } else cur += ch;
  }
  out.push(cur);
  return out;
}

// src/analyze/pipeline.ts
init_schema();

// src/analyze/mentions.ts
init_schema();
function escapeRe(s) {
  return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}
function findMentions(answer, cfg) {
  const found = [];
  for (const b of trackedBrands(cfg)) {
    const names = [b.name, ...b.aliases].filter(Boolean);
    let best = -1;
    for (const n of names) {
      const re = new RegExp(`(?<![\\w@/.-])${escapeRe(n)}(?![\\w-])`, "i");
      const m = re.exec(answer);
      if (m && (best === -1 || m.index < best)) best = m.index;
    }
    if (best >= 0) found.push({ brand: b.name, position: 0, index: best });
  }
  found.sort((a, b) => a.index - b.index);
  found.forEach((m, i) => m.position = i + 1);
  return found;
}
function mergePositions(tracked, discovered, answer) {
  const all = [...tracked];
  const have = new Set(tracked.map((m) => m.brand.toLowerCase()));
  for (const name of discovered) {
    if (have.has(name.toLowerCase())) continue;
    const re = new RegExp(`(?<![\\w@/.-])${escapeRe(name)}(?![\\w-])`, "i");
    const m = re.exec(answer);
    if (m) all.push({ brand: name, position: 0, index: m.index });
  }
  all.sort((a, b) => a.index - b.index);
  all.forEach((m, i) => m.position = i + 1);
  return all;
}

// src/analyze/citations.ts
var SOCIAL = ["reddit.com", "youtube.com", "youtu.be", "linkedin.com", "x.com", "twitter.com", "facebook.com", "instagram.com", "tiktok.com", "quora.com", "medium.com", "substack.com", "threads.net", "pinterest.com", "news.ycombinator.com", "producthunt.com", "github.com", "stackoverflow.com", "discord.com"];
var PR_WIRE = ["prnewswire.com", "businesswire.com", "globenewswire.com", "prweb.com", "newswire.com", "accesswire.com", "einpresswire.com", "openpr.com", "marketwired.com"];
var INSTITUTION_TLDS = [".edu", ".gov", ".ac.uk", ".org", ".int", ".mil"];
var INSTITUTIONS = ["wikipedia.org", "wikimedia.org", "britannica.com", "nih.gov", "who.int", "ieee.org", "acm.org", "arxiv.org"];
var REVIEW_AND_MEDIA_HINTS = ["g2.com", "capterra.com", "trustradius.com", "getapp.com", "softwareadvice.com", "trustpilot.com", "gartner.com", "forrester.com", "techradar.com", "zapier.com", "forbes.com", "techcrunch.com", "theverge.com", "wired.com", "cnet.com", "pcmag.com", "nytimes.com", "wsj.com", "bloomberg.com", "reuters.com", "hubspot.com"];
function domainOf(url) {
  try {
    const h = new URL(url).hostname.toLowerCase();
    return h.startsWith("www.") ? h.slice(4) : h;
  } catch {
    return url.toLowerCase();
  }
}
function hostMatches(domain, rule) {
  rule = rule.toLowerCase().replace(/^www\./, "");
  return domain === rule || domain.endsWith("." + rule);
}
function classifyCitation(url, cfg) {
  const domain = domainOf(url);
  const lower = url.toLowerCase();
  for (const r of cfg.citationRules) {
    const m = r.match.toLowerCase().replace(/^https?:\/\//, "").replace(/^www\./, "");
    if (m.includes("/")) {
      if (lower.replace(/^https?:\/\//, "").replace(/^www\./, "").startsWith(m)) return r.category;
    } else if (hostMatches(domain, m)) return r.category;
  }
  if (cfg.brand.domains.some((d2) => hostMatches(domain, d2))) return "owned";
  if (cfg.competitors.some((c) => c.domains.some((d2) => hostMatches(domain, d2)))) return "competition";
  if (SOCIAL.some((s) => hostMatches(domain, s))) return "social";
  if (PR_WIRE.some((s) => hostMatches(domain, s))) return "pr_wire";
  if (INSTITUTIONS.some((s) => hostMatches(domain, s)) || INSTITUTION_TLDS.some((t) => domain.endsWith(t))) return "earned_institutions";
  if (REVIEW_AND_MEDIA_HINTS.some((s) => hostMatches(domain, s))) return "earned_media";
  if (/news|times|post|journal|magazine|review|blog|insider|daily|weekly|tribune|herald|gazette/.test(domain)) return "earned_media";
  return "other";
}
function classifyAll(urls, cfg) {
  const seen = /* @__PURE__ */ new Set();
  const out = [];
  for (const raw of urls) {
    const url = normalizeUrl(raw);
    if (!url || seen.has(url)) continue;
    seen.add(url);
    out.push({ url, domain: domainOf(url), category: classifyCitation(url, cfg), position: out.length + 1 });
  }
  return out;
}
function normalizeUrl(u) {
  try {
    const url = new URL(u);
    if (!/^https?:$/.test(url.protocol)) return null;
    ["utm_source", "utm_medium", "utm_campaign", "utm_term", "utm_content", "ref", "fbclid", "gclid"].forEach((p) => url.searchParams.delete(p));
    url.hash = "";
    return url.toString();
  } catch {
    return null;
  }
}
function isEngineOrJunkUrl(u) {
  const d2 = domainOf(u);
  return ["chatgpt.com", "openai.com", "perplexity.ai", "gemini.google.com", "google.com", "claude.ai", "anthropic.com", "googleusercontent.com", "gstatic.com", "bing.com", "duckduckgo.com", "accounts.google.com", "support.google.com", "policies.google.com", "oaistatic.com", "oaiusercontent.com"].some(
    (x) => d2 === x || d2.endsWith("." + x)
  );
}

// src/analyze/extract.ts
init_schema();
async function extractWithLlm(answer, cfg, opts) {
  const names = trackedBrands(cfg).map((b) => b.name);
  const prompt = `You analyse an AI answer engine's response for brand monitoring in the category "${cfg.category}".

Tracked brands (use these exact spellings when they appear, including via aliases): ${names.join(", ")}
Aliases: ${trackedBrands(cfg).filter((b) => b.aliases.length).map((b) => `${b.name} = ${b.aliases.join("/")}`).join("; ") || "none"}

Tasks:
1. "brands": list every company/product/brand that the answer recommends, compares or names as an option in this category, in order of first appearance. Use canonical names. Exclude generic terms, the answer engine itself, and sources that are only cited, not recommended.
${opts.wantClaims ? `2. "claims": for each TRACKED brand mentioned, extract each distinct evaluative statement about it as a claim with polarity "positive" or "negative" (no neutral \u2014 pick the closer one; skip purely factual statements) and a 1-3 word theme (e.g. "pricing", "ease of use", "support", "integrations", "performance").` : `2. "claims": return an empty array.`}

Return ONLY JSON: {"brands": string[], "claims": [{"brand": string, "text": string, "polarity": "positive"|"negative", "theme": string}]}

ANSWER:
"""
${answer.slice(0, 12e3)}
"""`;
  const res = await askClaudeJson(prompt, { model: cfg.llm.fastModel, maxTokens: 2e3 });
  return { brands: Array.isArray(res.brands) ? res.brands.filter((b) => typeof b === "string") : [], claims: Array.isArray(res.claims) ? res.claims.filter((c) => c && c.brand && c.text && (c.polarity === "positive" || c.polarity === "negative")) : [] };
}

// src/analyze/pipeline.ts
async function analyzeExecution(db2, cfg, executionId, opts = {}) {
  const ex = db2.prepare(`SELECT e.*, p.type AS prompt_type FROM executions e JOIN prompts p ON p.id = e.prompt_id WHERE e.id = ?`).get(executionId);
  if (!ex || ex.status !== "ok") return;
  const answer = ex.answer_text ?? "";
  db2.prepare(`DELETE FROM mentions WHERE execution_id = ?`).run(executionId);
  db2.prepare(`DELETE FROM citations WHERE execution_id = ?`).run(executionId);
  db2.prepare(`DELETE FROM claims WHERE execution_id = ?`).run(executionId);
  let mentions = findMentions(answer, cfg);
  const trackedNames = new Set(trackedBrands(cfg).map((b) => b.name.toLowerCase()));
  const excluded = new Set(cfg.excludeBrands.map((b) => b.toLowerCase()));
  if (opts.llm !== false) {
    try {
      const wantClaims = ex.prompt_type === "sentiment" || ex.prompt_type === "competitor" || ex.prompt_type === "accuracy";
      const x = await extractWithLlm(answer, cfg, { wantClaims });
      const discovered = x.brands.filter((b) => !trackedNames.has(b.toLowerCase()) && !excluded.has(b.toLowerCase()));
      mentions = mergePositions(mentions, discovered, answer);
      const up = db2.prepare(`INSERT INTO unmapped_brands (name, seen, last_seen) VALUES (?, 1, datetime('now')) ON CONFLICT(name) DO UPDATE SET seen = seen + 1, last_seen = datetime('now')`);
      for (const d2 of discovered) up.run(d2);
      const ic = db2.prepare(`INSERT INTO claims (execution_id, brand, text, polarity, theme) VALUES (?, ?, ?, ?, ?)`);
      for (const c of x.claims) if (trackedNames.has(c.brand.toLowerCase())) ic.run(executionId, canonical(c.brand, cfg), c.text, c.polarity, c.theme ?? "");
    } catch (err) {
      process.stderr.write(`  (llm extraction skipped for execution ${executionId}: ${err.message.split("\n")[0]})
`);
    }
  }
  const im = db2.prepare(`INSERT OR REPLACE INTO mentions (execution_id, brand, position, tracked) VALUES (?, ?, ?, ?)`);
  for (const m of mentions) im.run(executionId, m.brand, m.position, trackedNames.has(m.brand.toLowerCase()) ? 1 : 0);
  const urls = safeJson(ex.answer_html ? extractUrls(ex.answer_html) : [], []);
  const cits = classifyAll(urls.filter((u) => !isEngineOrJunkUrl(u)), cfg);
  const icit = db2.prepare(`INSERT INTO citations (execution_id, url, domain, category, position) VALUES (?, ?, ?, ?, ?)`);
  for (const c of cits) icit.run(executionId, c.url, c.domain, c.category, c.position);
}
function canonical(name, cfg) {
  const b = trackedBrands(cfg).find((b2) => b2.name.toLowerCase() === name.toLowerCase() || b2.aliases.some((a) => a.toLowerCase() === name.toLowerCase()));
  return b?.name ?? name;
}
function safeJson(v, fallback) {
  return v ?? fallback;
}
function extractUrls(html) {
  const t = html.trim();
  if (t.startsWith("[")) {
    try {
      return JSON.parse(t).filter((u) => typeof u === "string");
    } catch {
    }
  }
  const out = [];
  const re = /https?:\/\/[^\s"'<>)\]]+/g;
  let m;
  while (m = re.exec(t)) out.push(m[0].replace(/[.,;:]+$/, ""));
  return out;
}
async function reanalyzeAll(db2, cfg, opts = {}) {
  const rows = db2.prepare(`SELECT id FROM executions WHERE status = 'ok' ${opts.since ? "AND run_date >= ?" : ""} ORDER BY id`).all(...opts.since ? [opts.since] : []);
  let i = 0;
  for (const r of rows) {
    await analyzeExecution(db2, cfg, r.id, opts);
    opts.onProgress?.(++i, rows.length);
  }
  return rows.length;
}

// src/engines/types.ts
var ENGINES = {
  chatgpt: { id: "chatgpt", name: "ChatGPT", url: "https://chatgpt.com/", showsFanouts: true },
  perplexity: { id: "perplexity", name: "Perplexity", url: "https://www.perplexity.ai/", showsFanouts: true },
  gemini: { id: "gemini", name: "Gemini", url: "https://gemini.google.com/app", showsFanouts: false },
  claude: { id: "claude", name: "Claude", url: "https://claude.ai/new", showsFanouts: true },
  aimode: { id: "aimode", name: "Google AI Mode", url: "https://www.google.com/search?udm=50&q=", showsFanouts: true },
  aio: { id: "aio", name: "Google AI Overviews", url: "https://www.google.com/search?q=", showsFanouts: false }
};

// src/engines/run.ts
init_cdp();

// src/engines/browser/driver.ts
import fs3 from "fs";
import path4 from "path";
import { fileURLToPath } from "url";
init_load();
init_cdp();

// src/engines/browser/selectors.json
var selectors_default = {
  _comment: "DOM selectors per engine. These break when engines redesign \u2014 edit here (or in ~/.getfound/selectors.json which overrides) and send a PR. Each list is tried in order.",
  chatgpt: {
    input: [
      "#prompt-textarea",
      "div[contenteditable='true'][id='prompt-textarea']",
      "textarea[data-id]",
      "div.ProseMirror[contenteditable='true']",
      "div[role='textbox'][contenteditable='true']",
      "[contenteditable='true']"
    ],
    submit: [
      "button[data-testid='send-button']",
      "button[aria-label='Send prompt']"
    ],
    answer: [
      "[data-message-author-role='assistant']",
      "article[data-turn='assistant']"
    ],
    streaming: [
      "button[data-testid='stop-button']",
      "button[aria-label='Stop streaming']"
    ],
    citationLinks: [
      "[data-message-author-role='assistant'] a[href^='http']"
    ],
    fanouts: [
      "[data-testid*='search'] span",
      "div[class*='search'] li",
      "span[class*='search-query']"
    ],
    loginWall: [
      "button[data-testid='login-button']",
      "a[href*='auth/login']",
      "a[href*='/auth/login']",
      "button[data-testid='signup-button']"
    ]
  },
  perplexity: {
    input: [
      "div[role='textbox'][contenteditable='true']",
      "div[role='textbox']",
      "textarea[placeholder*='Ask']",
      "div[contenteditable='true'][id='ask-input']",
      "textarea"
    ],
    submit: [
      "button[aria-label='Submit']",
      "button[data-testid='submit-button']"
    ],
    answer: [
      "[data-testid='answer']",
      "div[id^='markdown-content']",
      "div.prose",
      "div[class*='prose']",
      "div.markdown"
    ],
    streaming: [
      "button[aria-label='Stop']",
      "button[aria-label='Stop generating']"
    ],
    citationLinks: [
      "a[href^='http'][class*='citation']",
      "a[data-testid*='source']",
      "div[class*='prose'] a[href^='http']",
      "a[href^='http']:not([href*='perplexity.ai'])"
    ],
    fanouts: [
      "div[class*='search'] span[class*='query']",
      "span:has(> svg) + span",
      "div[class*='Searching'] span"
    ],
    loginWall: [
      "[data-testid='login-modal']"
    ]
  },
  gemini: {
    input: [
      "rich-textarea div[contenteditable='true']",
      "div.ql-editor[contenteditable='true']",
      "div[contenteditable='true']",
      "div[role='textbox'][contenteditable='true']",
      "[contenteditable='true']"
    ],
    submit: [
      "button.send-button",
      "button[aria-label*='Send']"
    ],
    answer: [
      "message-content",
      "model-response .markdown",
      "div.response-container"
    ],
    streaming: [
      "button[aria-label*='Stop']",
      ".stop-button"
    ],
    citationLinks: [
      "message-content a[href^='http']",
      "sources-list a[href^='http']",
      "a.source-link[href^='http']"
    ],
    fanouts: [],
    loginWall: [
      "a[href*='accounts.google.com/ServiceLogin']",
      "a[aria-label='Sign in']"
    ]
  },
  claude: {
    input: [
      "div.ProseMirror[contenteditable='true']",
      "div[contenteditable='true'][data-placeholder]",
      "fieldset div[contenteditable='true']",
      "div[role='textbox'][contenteditable='true']",
      "[contenteditable='true']"
    ],
    submit: [
      "button[aria-label='Send message']",
      "button[aria-label='Send Message']"
    ],
    answer: [
      "div[data-is-streaming]",
      "div.font-claude-message",
      "div[class*='font-claude']"
    ],
    streaming: [
      "div[data-is-streaming='true']",
      "button[aria-label='Stop response']"
    ],
    citationLinks: [
      "div[class*='font-claude'] a[href^='http']",
      "a[href^='http']:not([href*='claude.ai']):not([href*='anthropic.com'])"
    ],
    fanouts: [
      "div[class*='search'] span",
      "button:has(svg) span[class*='truncate']"
    ],
    loginWall: [
      "a[href*='/login']",
      "button:has-text('Continue with Google')"
    ]
  },
  aimode: {
    input: [
      "textarea[name='q']",
      "div[contenteditable='true'][role='textbox']"
    ],
    submit: [],
    answer: [
      "div[data-container-id]",
      "div[jsname][data-hveid] div[data-md]",
      "div[data-subtree='aimc']",
      "div[data-rl]"
    ],
    streaming: [
      "div[aria-busy='true']"
    ],
    citationLinks: [
      "div[data-subtree='aimc'] a[href^='http']",
      "a[href^='http'][data-ved]",
      "a[href^='http']:not([href*='google.com'])"
    ],
    fanouts: [
      "div[data-subtree='aimc'] span[class*='chip']",
      "div[jsname] span[role='text']"
    ],
    loginWall: []
  },
  aio: {
    input: [
      "textarea[name='q']"
    ],
    submit: [],
    answer: [
      "div[data-attrid='AIOverview']",
      "div#m-x-content",
      "div[jscontroller][data-mcpr]",
      "div.YzCcne"
    ],
    streaming: [],
    citationLinks: [
      "div[data-attrid='AIOverview'] a[href^='http']",
      "div#m-x-content a[href^='http']"
    ],
    fanouts: [],
    loginWall: []
  },
  _consentDismiss: [
    "button:has-text('Only necessary')",
    "button:has-text('Reject all')",
    "button:has-text('Accept all')",
    "button:has-text('Allow all')",
    "button:has-text('I agree')",
    "button[aria-label='Close']"
  ]
};

// src/engines/browser/driver.ts
function loadSelectors() {
  const base = selectors_default;
  const override = path4.join(homeDir(), "selectors.json");
  if (fs3.existsSync(override)) {
    try {
      const o = JSON.parse(fs3.readFileSync(override, "utf8"));
      return { ...base, ...o };
    } catch {
    }
  }
  return base;
}
var sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function firstVisible(page, sels, timeoutMs) {
  const t0 = Date.now();
  while (Date.now() - t0 < timeoutMs) {
    for (const s of sels) {
      const loc = page.locator(s).first();
      if (await loc.count() && await loc.isVisible().catch(() => false)) return loc;
    }
    await sleep(250);
  }
  return null;
}
async function dismissConsent(page) {
  const sels = loadSelectors()._consentDismiss ?? [];
  for (const s of sels) {
    const loc = page.locator(s).first();
    if (await loc.count() && await loc.isVisible().catch(() => false)) {
      await loc.click({ timeout: 2e3 }).catch(() => {
      });
      await sleep(400);
      return;
    }
  }
}
async function anyPresent(page, sels) {
  for (const s of sels) if (await page.locator(s).count()) return true;
  return false;
}
async function runInBrowser(page, job, cfg, opts = {}) {
  const meta = ENGINES[job.engine];
  const sel = loadSelectors()[job.engine];
  if (!sel) return { answerText: "", citations: [], fanouts: [], status: "error", error: `no selectors for ${job.engine}` };
  const timeout = cfg.browser.answerTimeoutSec * 1e3;
  try {
    if (job.engine === "aimode" || job.engine === "aio") {
      await page.goto(meta.url + encodeURIComponent(job.sentText), { waitUntil: "domcontentloaded", timeout: 45e3 });
    } else {
      await page.goto(meta.url, { waitUntil: "domcontentloaded", timeout: 45e3 });
      await sleep(1500);
      await dismissConsent(page);
      if (/\/auth\/login|accounts\.google\.com|\/login\b|\/signup\b/.test(page.url()) || await anyPresent(page, sel.loginWall)) return { answerText: "", citations: [], fanouts: [], status: "blocked", error: `login required on ${meta.name} \u2014 run \`getfound login\`` };
      const input = await firstVisible(page, sel.input, 2e4);
      if (!input) return { answerText: "", citations: [], fanouts: [], status: "blocked", error: `prompt input not found on ${meta.name} (selectors may be stale, or a captcha/login wall is showing)` };
      await input.click();
      await page.keyboard.type(job.sentText, { delay: 8 });
      await sleep(300);
      const submit = await firstVisible(page, sel.submit, 1500);
      if (submit) await submit.click();
      else await page.keyboard.press("Enter");
    }
    const t0 = Date.now();
    let lastText = "";
    let stableSince = 0;
    let text = "";
    while (Date.now() - t0 < timeout) {
      await sleep(1e3);
      const streaming = sel.streaming.length ? await anyPresent(page, sel.streaming) : false;
      text = await readAnswer(page, sel.answer, job.engine);
      if (text && text === lastText && !streaming) {
        if (!stableSince) stableSince = Date.now();
        else if (Date.now() - stableSince > (job.engine === "aimode" || job.engine === "aio" ? 2500 : 4e3)) break;
      } else {
        stableSince = 0;
        lastText = text;
      }
    }
    if (job.engine === "aio" && !text) return { answerText: "", citations: [], fanouts: [], status: "empty", error: "no AI Overview shown for this query" };
    if (!text) return { answerText: "", citations: [], fanouts: [], status: "empty", error: `no answer captured on ${meta.name} within ${cfg.browser.answerTimeoutSec}s` };
    if (await anyPresent(page, sel.loginWall) || /^(sign (in|up)|log in|continue with google)/i.test(text) || /sign (in|up) (to continue|and repeat)/i.test(text.slice(0, 200)))
      return { answerText: "", citations: [], fanouts: [], status: "blocked", error: `${meta.name} asked for sign-in after the prompt \u2014 run \`getfound login\`` };
    const citations = await collectLinks(page, sel.citationLinks, sel.answer);
    const fanouts = await collectFanouts(page, sel.fanouts);
    let screenshotPath;
    if (opts.screenshot !== false) {
      screenshotPath = path4.join(screenshotsDir(), `${job.runDate}_${job.engine}_${job.promptId}${job.personaId ? "_" + job.personaId : ""}.png`);
      await page.screenshot({ path: screenshotPath, fullPage: false }).catch(() => screenshotPath = void 0);
    }
    return { answerText: text, citations, fanouts, status: "ok", screenshotPath };
  } catch (err) {
    return { answerText: "", citations: [], fanouts: [], status: "error", error: err.message.split("\n")[0] };
  }
}
async function readAnswer(page, sels, engine) {
  for (const s of sels) {
    const loc = page.locator(s);
    const n = await loc.count();
    if (!n) continue;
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
async function collectLinks(page, sels, answerSels) {
  const out = [];
  const tryAdd = (hrefs) => {
    for (const h of hrefs) if (h && /^https?:/.test(h) && !isEngineOrJunkUrl(h) && !out.includes(h)) out.push(h);
  };
  for (const s of sels) {
    const hrefs = await page.locator(s).evaluateAll((els) => els.map((e) => e.href)).catch(() => []);
    tryAdd(hrefs);
    if (out.length) break;
  }
  if (!out.length) {
    for (const s of answerSels) {
      const hrefs = await page.locator(`${s} a[href^='http']`).evaluateAll((els) => els.map((e) => e.href)).catch(() => []);
      tryAdd(hrefs);
      if (out.length) break;
    }
  }
  return out.map(unwrapRedirect);
}
function unwrapRedirect(u) {
  try {
    const url = new URL(u);
    if (/google\./.test(url.hostname) && url.pathname === "/url") return url.searchParams.get("q") ?? url.searchParams.get("url") ?? u;
    if (url.hostname.endsWith("bing.com") && url.pathname.startsWith("/ck/")) return u;
    return u;
  } catch {
    return u;
  }
}
async function collectFanouts(page, sels) {
  const out = [];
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

// src/engines/api/index.ts
function apiAvailable(engine) {
  switch (engine) {
    case "chatgpt":
      return !!process.env.OPENAI_API_KEY;
    case "perplexity":
      return !!process.env.PERPLEXITY_API_KEY;
    case "gemini":
      return !!process.env.GEMINI_API_KEY || !!process.env.GOOGLE_API_KEY;
    case "claude":
      return !!process.env.ANTHROPIC_API_KEY;
    default:
      return false;
  }
}
async function runViaApi(job, region) {
  try {
    switch (job.engine) {
      case "chatgpt":
        return await openai(job.sentText, region);
      case "perplexity":
        return await perplexity(job.sentText, region);
      case "gemini":
        return await gemini(job.sentText);
      case "claude":
        return await anthropic(job.sentText, region);
      default:
        return { answerText: "", citations: [], fanouts: [], status: "error", error: `${job.engine} has no API driver (front-end only)` };
    }
  } catch (err) {
    return { answerText: "", citations: [], fanouts: [], status: "error", error: err.message.split("\n")[0] };
  }
}
async function post(url, headers, body) {
  const r = await fetch(url, { method: "POST", headers: { "content-type": "application/json", ...headers }, body: JSON.stringify(body) });
  if (!r.ok) throw new Error(`${url} \u2192 HTTP ${r.status}: ${(await r.text()).slice(0, 300)}`);
  return r.json();
}
async function openai(prompt, region) {
  const model = process.env.GETFOUND_OPENAI_MODEL ?? "gpt-5";
  const data = await post(
    "https://api.openai.com/v1/responses",
    { authorization: `Bearer ${process.env.OPENAI_API_KEY}` },
    { model, input: prompt, tools: [{ type: "web_search", user_location: { type: "approximate", country: region.slice(0, 2).toUpperCase() } }] }
  );
  const text = [];
  const cites = [];
  const fanouts = [];
  for (const item of data.output ?? []) {
    if (item.type === "web_search_call" && item.action?.query) fanouts.push(item.action.query);
    if (item.type === "message")
      for (const c of item.content ?? []) {
        if (c.type === "output_text") {
          text.push(c.text);
          for (const a of c.annotations ?? []) if (a.type === "url_citation" && a.url) cites.push(a.url);
        }
      }
  }
  return { answerText: text.join("\n"), citations: cites, fanouts, model, status: text.length ? "ok" : "empty" };
}
async function perplexity(prompt, region) {
  const model = process.env.GETFOUND_PERPLEXITY_MODEL ?? "sonar-pro";
  const data = await post(
    "https://api.perplexity.ai/chat/completions",
    { authorization: `Bearer ${process.env.PERPLEXITY_API_KEY}` },
    { model, messages: [{ role: "user", content: prompt }], web_search_options: { user_location: { country: region.slice(0, 2).toUpperCase() } } }
  );
  const answer = data.choices?.[0]?.message?.content ?? "";
  const cites = (data.citations ?? data.search_results?.map((s) => s.url) ?? []).filter(Boolean);
  return { answerText: answer, citations: cites, fanouts: [], model, status: answer ? "ok" : "empty" };
}
async function gemini(prompt) {
  const model = process.env.GETFOUND_GEMINI_MODEL ?? "gemini-2.5-flash";
  const key = process.env.GEMINI_API_KEY ?? process.env.GOOGLE_API_KEY;
  const data = await post(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${key}`, {}, { contents: [{ parts: [{ text: prompt }] }], tools: [{ google_search: {} }] });
  const cand = data.candidates?.[0];
  const answer = (cand?.content?.parts ?? []).map((p) => p.text ?? "").join("");
  const gm = cand?.groundingMetadata ?? {};
  const cites = (gm.groundingChunks ?? []).map((c) => c.web?.uri).filter(Boolean);
  const fanouts = gm.webSearchQueries ?? [];
  return { answerText: answer, citations: cites, fanouts, model, status: answer ? "ok" : "empty" };
}
async function anthropic(prompt, region) {
  const model = process.env.GETFOUND_ANTHROPIC_MODEL ?? "claude-sonnet-5-6";
  const data = await post(
    "https://api.anthropic.com/v1/messages",
    { "x-api-key": process.env.ANTHROPIC_API_KEY, "anthropic-version": "2023-06-01" },
    { model, max_tokens: 2048, messages: [{ role: "user", content: prompt }], tools: [{ type: "web_search_20250305", name: "web_search", max_uses: 5, user_location: { type: "approximate", country: region.slice(0, 2).toUpperCase() } }] }
  );
  const text = [];
  const cites = [];
  const fanouts = [];
  for (const b of data.content ?? []) {
    if (b.type === "text") {
      text.push(b.text);
      for (const c of b.citations ?? []) if (c.url) cites.push(c.url);
    }
    if (b.type === "server_tool_use" && b.input?.query) fanouts.push(b.input.query);
    if (b.type === "web_search_tool_result") {
      for (const r of b.content ?? []) if (r.url) cites.push(r.url);
    }
  }
  return { answerText: text.join("\n"), citations: [...new Set(cites)], fanouts, model, status: text.length ? "ok" : "empty" };
}

// src/engines/run.ts
function planJobs(db2, cfg, opts) {
  const runDate = opts.date ?? todayET();
  const engines = opts.engines ?? cfg.engines;
  let prompts2 = listPrompts(db2, { tag: opts.tag, topicId: opts.topicId });
  if (opts.limit) prompts2 = prompts2.slice(0, opts.limit);
  const personas = [{ id: "", description: "" }, ...cfg.personas];
  const exists = db2.prepare(`SELECT status FROM executions WHERE prompt_id = ? AND engine = ? AND region = ? AND persona_id = ? AND run_date = ?`);
  const jobs = [];
  let skipped = 0;
  for (const p of prompts2)
    for (const engine of engines)
      for (const region of cfg.regions)
        for (const per of personas) {
          const row = exists.get(p.id, engine, region, per.id, runDate);
          if (row && row.status === "ok" && !opts.force) {
            skipped++;
            continue;
          }
          const sentText = per.description ? `${per.description.trim()}

${p.text}` : p.text;
          jobs.push({ promptId: p.id, promptText: p.text, sentText, engine, region, personaId: per.id, runDate });
        }
  return { jobs, skipped };
}
function storeExecution(db2, job, driver, r, ms) {
  db2.prepare(
    `INSERT INTO executions (prompt_id, engine, region, persona_id, run_date, driver, model, status, answer_text, answer_html, screenshot_path, fanouts, error, duration_ms)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
     ON CONFLICT(prompt_id, engine, region, persona_id, run_date) DO UPDATE SET
       driver = excluded.driver, model = excluded.model, status = excluded.status, answer_text = excluded.answer_text,
       answer_html = excluded.answer_html, screenshot_path = excluded.screenshot_path, fanouts = excluded.fanouts,
       error = excluded.error, duration_ms = excluded.duration_ms, created_at = datetime('now')`
  ).run(job.promptId, job.engine, job.region, job.personaId, job.runDate, driver, r.model ?? null, r.status, r.answerText, JSON.stringify(r.citations), r.screenshotPath ?? null, JSON.stringify(r.fanouts), r.error ?? null, ms);
  return db2.prepare(`SELECT id FROM executions WHERE prompt_id = ? AND engine = ? AND region = ? AND persona_id = ? AND run_date = ?`).get(job.promptId, job.engine, job.region, job.personaId, job.runDate).id;
}
async function runAll(db2, cfg, opts = {}) {
  const emit = opts.onEvent ?? (() => {
  });
  const { jobs, skipped } = planJobs(db2, cfg, opts);
  const byEngine = {};
  for (const j of jobs) (byEngine[j.engine] ??= []).push(j);
  emit({ type: "plan", total: jobs.length, skipped, byEngine: Object.fromEntries(Object.entries(byEngine).map(([k, v]) => [k, v.length])) });
  if (!jobs.length) {
    emit({ type: "finish", ok: 0, failed: 0 });
    return { ok: 0, failed: 0 };
  }
  const driver = opts.driver ?? "auto";
  const needBrowser = Object.keys(byEngine).some((e) => driver === "cdp" || driver === "auto" && !apiAvailable(e));
  let ok = 0, failed = 0;
  const chrome = needBrowser ? await openChrome(cfg) : null;
  try {
    await Promise.all(
      Object.entries(byEngine).map(async ([engineId, list]) => {
        const engine = engineId;
        const useApi = driver === "api" || driver === "auto" && apiAvailable(engine) && false;
        if (driver === "api" && !apiAvailable(engine)) {
          emit({ type: "engine-blocked", engine, reason: "no API key for this engine" });
          failed += list.length;
          return;
        }
        const page = useApi ? null : await chrome.context.newPage();
        let consecutiveBlocked = 0;
        for (const job of list) {
          emit({ type: "start", job, driver: useApi ? "api" : "cdp" });
          const t0 = Date.now();
          const r = useApi ? await runViaApi(job, job.region) : await runInBrowser(page, job, cfg);
          const ms = Date.now() - t0;
          const id = storeExecution(db2, job, useApi ? "api" : "cdp", r, ms);
          if (r.status === "ok") {
            ok++;
            consecutiveBlocked = 0;
            await analyzeExecution(db2, cfg, id, { llm: opts.llm });
          } else {
            failed++;
            if (r.status === "blocked") consecutiveBlocked++;
          }
          emit({ type: "done", job, result: r, ms });
          if (consecutiveBlocked >= 2) {
            emit({ type: "engine-blocked", engine, reason: r.error ?? "blocked" });
            failed += list.length - list.indexOf(job) - 1;
            break;
          }
          if (!useApi) await new Promise((res) => setTimeout(res, 1500 + Math.random() * 2500));
        }
        await page?.close().catch(() => {
        });
      })
    );
  } finally {
    await chrome?.close();
  }
  emit({ type: "finish", ok, failed });
  return { ok, failed };
}
async function ingestAnswer(db2, cfg, args) {
  const p = db2.prepare(`SELECT text FROM prompts WHERE id = ?`).get(args.promptId);
  if (!p) throw new Error(`unknown prompt id ${args.promptId}`);
  const job = { promptId: args.promptId, promptText: p.text, sentText: p.text, engine: args.engine, region: args.region ?? cfg.regions[0], personaId: args.personaId ?? "", runDate: args.date ?? todayET() };
  const id = storeExecution(db2, job, args.driver ?? "manual", { answerText: args.answerText, citations: args.citations ?? [], fanouts: args.fanouts ?? [], status: args.answerText.trim() ? "ok" : "empty" }, 0);
  await analyzeExecution(db2, cfg, id, { llm: args.llm });
  return id;
}

// src/cli.ts
init_cdp();

// src/report/summary.ts
init_schema();

// src/metrics/compute.ts
function mean(xs) {
  const v = xs.filter((x) => Number.isFinite(x));
  return v.length ? v.reduce((a, b) => a + b, 0) / v.length : null;
}
function groupByEngine(runs) {
  const m = /* @__PURE__ */ new Map();
  for (const r of runs) (m.get(r.engine) ?? m.set(r.engine, []).get(r.engine)).push(r);
  return m;
}
function visibility(runs, brand) {
  const per = [];
  for (const [, rs] of groupByEngine(runs)) {
    const withAny = rs.filter((r) => r.brands.length > 0);
    if (!withAny.length) continue;
    per.push(withAny.filter((r) => has(r, brand)).length / withAny.length);
  }
  return mean(per);
}
function shareOfVoice(runs, brand) {
  const per = [];
  for (const [, rs] of groupByEngine(runs)) {
    const total = rs.reduce((a, r) => a + new Set(r.brands.map(lc)).size, 0);
    if (!total) continue;
    per.push(rs.filter((r) => has(r, brand)).length / total);
  }
  return mean(per);
}
function averagePosition(runs, brand) {
  const per = [];
  for (const [, rs] of groupByEngine(runs)) {
    const mine = rs.filter((r) => has(r, brand));
    if (!mine.length) continue;
    per.push(mine.reduce((a, r) => a + (r.brands.findIndex((b) => lc(b) === lc(brand)) + 1), 0) / mine.length);
  }
  return mean(per);
}
function citationShare(runs, category = "owned") {
  const per = [];
  for (const [, rs] of groupByEngine(runs)) {
    const all = rs.reduce((a, r) => a + r.citationCategories.length, 0);
    if (!all) continue;
    per.push(rs.reduce((a, r) => a + r.citationCategories.filter((c) => c === category).length, 0) / all);
  }
  return mean(per);
}
function citationCoverage(runs, category = "owned") {
  const per = [];
  for (const [, rs] of groupByEngine(runs)) {
    if (!rs.length) continue;
    per.push(rs.filter((r) => r.citationCategories.includes(category)).length / rs.length);
  }
  return mean(per);
}
function sentimentPositive(claims) {
  const m = /* @__PURE__ */ new Map();
  for (const c of claims) {
    const e = m.get(c.engine) ?? { pos: 0, all: 0 };
    e.all++;
    if (c.polarity === "positive") e.pos++;
    m.set(c.engine, e);
  }
  return mean([...m.values()].filter((e) => e.all).map((e) => 100 * e.pos / e.all));
}
function brandTable(runs, brands) {
  return brands.map((b) => ({
    brand: b,
    visibility: visibility(runs, b),
    shareOfVoice: shareOfVoice(runs, b),
    avgPosition: averagePosition(runs, b),
    runs: runs.filter((r) => has(r, b)).length
  })).sort((a, b) => (b.visibility ?? -1) - (a.visibility ?? -1));
}
function visibilityRank(runs, brands, brand) {
  const t = brandTable(runs, brands);
  const i = t.findIndex((r) => lc(r.brand) === lc(brand));
  if (i < 0 || t[i].visibility === null || t[i].visibility === 0) return null;
  return i + 1;
}
var lc = (s) => s.toLowerCase();
var has = (r, brand) => r.brands.some((b) => lc(b) === lc(brand));

// src/metrics/query.ts
function where(f) {
  const w = ["e.status = 'ok'"];
  const a = [];
  if (f.from) w.push("e.run_date >= ?"), a.push(f.from);
  if (f.to) w.push("e.run_date <= ?"), a.push(f.to);
  if (f.topicId) w.push("p.topic_id = ?"), a.push(f.topicId);
  if (f.engine) w.push("e.engine = ?"), a.push(f.engine);
  if (f.personaId !== void 0) w.push("e.persona_id = ?"), a.push(f.personaId);
  if (f.region) w.push("e.region = ?"), a.push(f.region);
  if (f.promptType) w.push("p.type = ?"), a.push(f.promptType);
  if (f.intent) w.push("p.intent = ?"), a.push(f.intent);
  if (f.promptId) w.push("p.id = ?"), a.push(f.promptId);
  return { sql: w.join(" AND "), args: a };
}
function loadRuns(db2, f = {}) {
  const { sql, args } = where(f);
  const ex = db2.prepare(
    `SELECT e.id, e.prompt_id, e.engine, e.run_date, e.region, e.persona_id, p.topic_id, p.type, p.intent, p.tags
       FROM executions e JOIN prompts p ON p.id = e.prompt_id WHERE ${sql} ORDER BY e.run_date, e.id`
  ).all(...args);
  if (!ex.length) return [];
  const ids = ex.map((r) => r.id);
  const ph = ids.map(() => "?").join(",");
  const ments = db2.prepare(`SELECT execution_id, brand, position FROM mentions WHERE execution_id IN (${ph}) ORDER BY position`).all(...ids);
  const cits = db2.prepare(`SELECT execution_id, url, domain, category FROM citations WHERE execution_id IN (${ph}) ORDER BY position`).all(...ids);
  const mBy = /* @__PURE__ */ new Map();
  for (const m of ments) (mBy.get(m.execution_id) ?? mBy.set(m.execution_id, []).get(m.execution_id)).push(m.brand);
  const cBy = /* @__PURE__ */ new Map();
  for (const c of cits) (cBy.get(c.execution_id) ?? cBy.set(c.execution_id, []).get(c.execution_id)).push(c);
  const rows = ex.map((r) => ({
    executionId: r.id,
    promptId: r.prompt_id,
    topicId: r.topic_id,
    promptType: r.type,
    intent: r.intent,
    tags: JSON.parse(r.tags),
    runDate: r.run_date,
    region: r.region,
    personaId: r.persona_id,
    engine: r.engine,
    brands: mBy.get(r.id) ?? [],
    citations: cBy.get(r.id) ?? [],
    citationCategories: (cBy.get(r.id) ?? []).map((c) => c.category)
  }));
  return f.tag ? rows.filter((r) => r.tags.includes(f.tag)) : rows;
}
function loadClaims(db2, f = {}) {
  const { sql, args } = where(f);
  return db2.prepare(
    `SELECT e.engine, c.brand, c.polarity, c.theme, c.text, e.run_date AS runDate
       FROM claims c JOIN executions e ON e.id = c.execution_id JOIN prompts p ON p.id = e.prompt_id WHERE ${sql}`
  ).all(...args);
}

// src/report/summary.ts
function headline(runs, brand, brands, claims) {
  return {
    visibility: visibility(runs, brand),
    shareOfVoice: shareOfVoice(runs, brand),
    avgPosition: averagePosition(runs, brand),
    citationShare: citationShare(runs, "owned"),
    citationCoverage: citationCoverage(runs, "owned"),
    sentimentPositive: sentimentPositive(claims.filter((c) => c.brand.toLowerCase() === brand.toLowerCase())),
    rank: visibilityRank(runs, brands, brand),
    runs: runs.length,
    runsWithBrands: runs.filter((r) => r.brands.length).length
  };
}
function buildSummary(db2, cfg, filter = {}) {
  const to = filter.to ?? todayET();
  const from = filter.from ?? daysAgoET(30);
  const days = Math.max(1, Math.round((Date.parse(to) - Date.parse(from)) / 864e5) + 1);
  const prevTo = daysAgoET(days + Math.round((Date.parse(todayET()) - Date.parse(to)) / 864e5));
  const prevFrom = daysAgoET(2 * days - 1 + Math.round((Date.parse(todayET()) - Date.parse(to)) / 864e5));
  const f = { ...filter, from, to };
  const runs = loadRuns(db2, f);
  const prevRuns = loadRuns(db2, { ...filter, from: prevFrom, to: prevTo });
  const claims = loadClaims(db2, f);
  const prevClaims = loadClaims(db2, { ...filter, from: prevFrom, to: prevTo });
  const brand = cfg.brand.name;
  const brands = trackedBrands(cfg).map((b) => b.name);
  const byDay = /* @__PURE__ */ new Map();
  for (const r of runs) (byDay.get(r.runDate) ?? byDay.set(r.runDate, []).get(r.runDate)).push(r);
  const dailyVisibility = [...byDay.keys()].sort().map((date) => ({ date, value: visibility(byDay.get(date), brand) }));
  const topics = cfg.topics.map((t) => {
    const rs = runs.filter((r) => r.topicId === t.id);
    const table = brandTable(rs, brands);
    return { topicId: t.id, name: t.name, visibility: visibility(rs, brand), rank: visibilityRank(rs, brands, brand), leader: table[0]?.visibility ? table[0].brand : null, runs: rs.length, prompts: new Set(rs.map((r) => r.promptId)).size };
  }).sort((a, b) => (b.visibility ?? -1) - (a.visibility ?? -1));
  const engines = [...new Set(runs.map((r) => r.engine))].sort().map((e) => {
    const rs = runs.filter((r) => r.engine === e);
    return { engine: e, visibility: visibility(rs, brand), shareOfVoice: shareOfVoice(rs, brand), avgPosition: averagePosition(rs, brand), citationShare: citationShare(rs, "owned"), runs: rs.length };
  });
  const allCits = runs.flatMap((r) => r.citations);
  const catCount = /* @__PURE__ */ new Map();
  const domCount = /* @__PURE__ */ new Map();
  const compPages = /* @__PURE__ */ new Map();
  for (const c of allCits) {
    catCount.set(c.category, (catCount.get(c.category) ?? 0) + 1);
    const d2 = domCount.get(c.domain) ?? { category: c.category, count: 0 };
    d2.count++;
    domCount.set(c.domain, d2);
    if (c.category === "competition") compPages.set(c.url, (compPages.get(c.url) ?? 0) + 1);
  }
  const total = allCits.length || 1;
  const citationsByCategory = [...catCount.entries()].map(([category, count]) => ({ category, count, share: count / total })).sort((a, b) => b.count - a.count);
  const topDomains = [...domCount.entries()].map(([domain, v]) => ({ domain, category: v.category, count: v.count, share: v.count / total })).sort((a, b) => b.count - a.count).slice(0, 15);
  const topCompetitorPages = [...compPages.entries()].map(([url, count]) => ({ url, count })).sort((a, b) => b.count - a.count).slice(0, 10);
  const unmapped = db2.prepare(`SELECT name, seen FROM unmapped_brands ORDER BY seen DESC LIMIT 15`).all().filter((u) => !brands.some((b) => b.toLowerCase() === u.name.toLowerCase()));
  const themes = /* @__PURE__ */ new Map();
  for (const c of claims.filter((c2) => c2.brand.toLowerCase() === brand.toLowerCase())) {
    const t = themes.get(c.theme || "general") ?? { positive: 0, negative: 0 };
    t[c.polarity]++;
    themes.set(c.theme || "general", t);
  }
  const sentimentThemes = [...themes.entries()].map(([theme, v]) => ({ theme, ...v })).sort((a, b) => b.positive + b.negative - (a.positive + a.negative)).slice(0, 10);
  const promptCount = db2.prepare(`SELECT COUNT(*) AS n FROM prompts WHERE active = 1`).get().n;
  return {
    brand,
    period: { from, to },
    previous: { from: prevFrom, to: prevTo },
    headline: headline(runs, brand, brands, claims),
    previousHeadline: headline(prevRuns, brand, brands, prevClaims),
    dailyVisibility,
    topics,
    engines,
    competitors: brandTable(runs, brands),
    citationsByCategory,
    topDomains,
    topCompetitorPages,
    unmapped,
    sentimentThemes,
    promptCount,
    filter: f
  };
}
function promptBreakdown(db2, cfg, filter) {
  const runs = loadRuns(db2, filter);
  const by = /* @__PURE__ */ new Map();
  for (const r of runs) (by.get(r.promptId) ?? by.set(r.promptId, []).get(r.promptId)).push(r);
  const texts = new Map(db2.prepare(`SELECT id, text FROM prompts`).all().map((p) => [p.id, p.text]));
  return [...by.entries()].map(([promptId2, rs]) => ({
    promptId: promptId2,
    text: texts.get(promptId2) ?? "",
    topicId: rs[0].topicId,
    type: rs[0].promptType,
    visibility: visibility(rs, cfg.brand.name),
    runs: rs.length,
    brandsSeen: [...new Set(rs.flatMap((r) => r.brands))].slice(0, 8)
  })).sort((a, b) => (a.visibility ?? -1) - (b.visibility ?? -1));
}

// src/report/format.ts
import Table from "cli-table3";
import pc from "picocolors";
var pct = (v, digits = 0) => v === null || v === void 0 || Number.isNaN(v) ? "\u2014" : `${(v * 100).toFixed(digits)}%`;
var num = (v, digits = 1) => v === null || v === void 0 || Number.isNaN(v) ? "\u2014" : v.toFixed(digits);
function delta(cur, prev, opts = {}) {
  if (cur === null || prev === null) return pc.dim("(no prior)");
  const d2 = cur - prev;
  if (Math.abs(d2) < 1e-9) return pc.dim("\xB10");
  const s = opts.pct ? `${(d2 * 100).toFixed(1)} pts` : d2.toFixed(2);
  const good = opts.lowerIsBetter ? d2 < 0 : d2 > 0;
  return (good ? pc.green : pc.red)(`${d2 > 0 ? "+" : ""}${s}`);
}
function sparkline(values) {
  const bars = "\u2581\u2582\u2583\u2584\u2585\u2586\u2587\u2588";
  const nums = values.filter((v) => v !== null);
  if (!nums.length) return "";
  const min = Math.min(...nums), max = Math.max(...nums);
  return values.map((v) => v === null ? " " : bars[Math.min(7, Math.floor((v - min) / (max - min || 1) * 7.999))]).join("");
}
function renderDashboard(s) {
  const h = s.headline, p = s.previousHeadline;
  const out = [];
  out.push(pc.bold(`GetFound \xB7 AEO dashboard for ${pc.cyan(s.brand)}`));
  out.push(pc.dim(`${s.period.from} \u2192 ${s.period.to}  (vs ${s.previous.from} \u2192 ${s.previous.to})  \xB7  ${h.runs} executions \xB7 ${s.promptCount} prompts \xB7 engines: ${s.engines.map((e) => e.engine).join(", ") || "\u2014"}`));
  if (!h.runs) {
    out.push("");
    out.push(pc.yellow("No executions in this period. Run `getfound run` first."));
    return out.join("\n");
  }
  out.push("");
  const kpi = new Table({ head: ["Visibility", "Rank", "Share of voice", "Avg position", "Citation share", "Cited in", "Sentiment +"], style: { head: ["cyan"] } });
  kpi.push([
    `${pc.bold(pct(h.visibility))}  ${delta(h.visibility, p.visibility, { pct: true })}`,
    h.rank ? `#${h.rank} of ${s.competitors.length}` : "\u2014",
    `${pct(h.shareOfVoice)}  ${delta(h.shareOfVoice, p.shareOfVoice, { pct: true })}`,
    `${num(h.avgPosition)}  ${delta(h.avgPosition, p.avgPosition, { lowerIsBetter: true })}`,
    `${pct(h.citationShare)}  ${delta(h.citationShare, p.citationShare, { pct: true })}`,
    `${pct(h.citationCoverage)} of answers`,
    h.sentimentPositive === null ? "\u2014" : `${h.sentimentPositive.toFixed(0)}% positive`
  ]);
  out.push(kpi.toString());
  if (s.dailyVisibility.length > 1) out.push(`  daily visibility  ${sparkline(s.dailyVisibility.map((d2) => d2.value))}  ${pc.dim(`${s.dailyVisibility[0].date} \u2026 ${s.dailyVisibility.at(-1).date}`)}`);
  out.push("");
  out.push(pc.bold("Topics") + pc.dim("  (rank is the primary signal at topic level)"));
  const tt = new Table({ head: ["Topic", "Visibility", "Rank", "Leader", "Prompts", "Runs"], style: { head: ["cyan"] } });
  for (const t of s.topics) tt.push([t.name, pct(t.visibility), t.rank ? `#${t.rank}` : "\u2014", t.leader ?? "\u2014", t.prompts, t.runs]);
  out.push(tt.toString());
  out.push("");
  out.push(pc.bold("Engines"));
  const et = new Table({ head: ["Engine", "Visibility", "Share of voice", "Avg position", "Owned citation share", "Runs"], style: { head: ["cyan"] } });
  for (const e of s.engines) et.push([e.engine, pct(e.visibility), pct(e.shareOfVoice), num(e.avgPosition), pct(e.citationShare), e.runs]);
  out.push(et.toString());
  out.push("");
  out.push(pc.bold("Competitors") + pc.dim("  (visibility = share of answers that name at least one brand)"));
  const ct = new Table({ head: ["#", "Brand", "Visibility", "Share of voice", "Avg position", "Runs"], style: { head: ["cyan"] } });
  s.competitors.forEach((c, i) => ct.push([i + 1, c.brand === s.brand ? pc.cyan(pc.bold(c.brand)) : c.brand, pct(c.visibility), pct(c.shareOfVoice), num(c.avgPosition), c.runs]));
  out.push(ct.toString());
  if (s.unmapped.length) out.push(pc.dim(`  Unmapped brands seen in answers (add to competitors or excludeBrands): ${s.unmapped.map((u) => `${u.name} (${u.seen})`).join(", ")}`));
  out.push("");
  out.push(pc.bold("Citations"));
  if (!s.citationsByCategory.length) out.push(pc.dim("  no citations captured"));
  else {
    out.push("  " + s.citationsByCategory.map((c) => `${c.category} ${pct(c.share)}`).join("  \xB7  "));
    const dt = new Table({ head: ["Domain", "Category", "Citations", "Share"], style: { head: ["cyan"] } });
    for (const d2 of s.topDomains.slice(0, 10)) dt.push([d2.domain, d2.category, d2.count, pct(d2.share, 1)]);
    out.push(dt.toString());
  }
  if (s.topCompetitorPages.length) {
    out.push(pc.bold("  Competitor pages AI keeps citing") + pc.dim(" \u2014 study these; `getfound recommend` turns them into briefs"));
    for (const p2 of s.topCompetitorPages.slice(0, 5)) out.push(`   ${p2.count}\xD7 ${p2.url}`);
  }
  if (s.sentimentThemes.length) {
    out.push("");
    out.push(pc.bold("Sentiment themes") + pc.dim(" (claims about you; positive + negative = 100%)"));
    const st = new Table({ head: ["Theme", "Positive", "Negative"], style: { head: ["cyan"] } });
    for (const t of s.sentimentThemes) st.push([t.theme, t.positive, t.negative]);
    out.push(st.toString());
  }
  out.push("");
  out.push(readingGuide(s));
  return out.join("\n");
}
function readingGuide(s) {
  const h = s.headline;
  const lines = [];
  if (h.visibility !== null && h.citationShare !== null) {
    if (h.visibility >= 0.4 && h.citationShare < 0.1) lines.push("High visibility, low citation share \u2192 other people's pages tell your story. Priority: earn/own the cited pages.");
    if (h.visibility < 0.2 && h.citationShare >= 0.2) lines.push("Low visibility, high citation share \u2192 your pages are read but your name is not in the answer. Fix on-page: name the brand near the liftable answer.");
    if (h.visibility < 0.2 && h.citationShare < 0.1) lines.push("Low visibility and low citation share \u2192 AI does not see you yet. Start with discovery prompts you lose and the pages competitors are cited from.");
  }
  if (s.dailyVisibility.length < 7) lines.push(`Only ${s.dailyVisibility.length} day(s) of data \u2014 wait ~7 days before treating numbers as a baseline.`);
  return lines.length ? pc.dim(lines.map((l) => "\u2139 " + l).join("\n")) : "";
}

// src/report/markdown.ts
var d = (cur, prev, asPct = true, lowerBetter = false) => {
  if (cur === null || prev === null) return "";
  const x = cur - prev;
  if (Math.abs(x) < 1e-9) return " (\xB10)";
  const good = lowerBetter ? x < 0 : x > 0;
  return ` (${good ? "\u25B2" : "\u25BC"} ${asPct ? (Math.abs(x) * 100).toFixed(1) + " pts" : Math.abs(x).toFixed(2)})`;
};
function renderMarkdown(s) {
  const h = s.headline, p = s.previousHeadline;
  const L = [];
  L.push(`# AEO report \u2014 ${s.brand}`);
  L.push(`_${s.period.from} \u2192 ${s.period.to}_ \xB7 ${h.runs} executions \xB7 ${s.promptCount} prompts \xB7 engines: ${s.engines.map((e) => e.engine).join(", ") || "\u2014"}`);
  L.push("");
  L.push("## Headline");
  L.push("| Metric | Value | vs prior period |");
  L.push("|---|---|---|");
  L.push(`| Visibility score | **${pct(h.visibility)}** |${d(h.visibility, p.visibility)} |`);
  L.push(`| Visibility rank | ${h.rank ? `#${h.rank} of ${s.competitors.length}` : "\u2014"} | |`);
  L.push(`| Share of voice | ${pct(h.shareOfVoice)} |${d(h.shareOfVoice, p.shareOfVoice)} |`);
  L.push(`| Average position | ${num(h.avgPosition)} |${d(h.avgPosition, p.avgPosition, false, true)} |`);
  L.push(`| Owned citation share | ${pct(h.citationShare)} |${d(h.citationShare, p.citationShare)} |`);
  L.push(`| Cited in | ${pct(h.citationCoverage)} of answers | |`);
  L.push(`| Sentiment | ${h.sentimentPositive === null ? "\u2014" : h.sentimentPositive.toFixed(0) + "% positive"} | |`);
  if (s.dailyVisibility.length > 1) {
    L.push("");
    L.push("Daily visibility: " + s.dailyVisibility.map((x) => `${x.date.slice(5)} ${pct(x.value)}`).join(" \xB7 "));
  }
  L.push("");
  L.push("## Topics");
  L.push("| Topic | Visibility | Rank | Leader | Prompts | Runs |");
  L.push("|---|---|---|---|---|---|");
  for (const t of s.topics) L.push(`| ${t.name} | ${pct(t.visibility)} | ${t.rank ? "#" + t.rank : "\u2014"} | ${t.leader ?? "\u2014"} | ${t.prompts} | ${t.runs} |`);
  L.push("");
  L.push("## Engines");
  L.push("| Engine | Visibility | Share of voice | Avg position | Owned citation share | Runs |");
  L.push("|---|---|---|---|---|---|");
  for (const e of s.engines) L.push(`| ${e.engine} | ${pct(e.visibility)} | ${pct(e.shareOfVoice)} | ${num(e.avgPosition)} | ${pct(e.citationShare)} | ${e.runs} |`);
  L.push("");
  L.push("## Competitors");
  L.push("| # | Brand | Visibility | Share of voice | Avg position |");
  L.push("|---|---|---|---|---|");
  s.competitors.forEach((c, i) => L.push(`| ${i + 1} | ${c.brand === s.brand ? `**${c.brand}**` : c.brand} | ${pct(c.visibility)} | ${pct(c.shareOfVoice)} | ${num(c.avgPosition)} |`));
  if (s.unmapped.length) L.push(`
Unmapped brands seen: ${s.unmapped.map((u) => `${u.name} (${u.seen})`).join(", ")}`);
  L.push("");
  L.push("## Citations");
  if (s.citationsByCategory.length) {
    L.push(s.citationsByCategory.map((c) => `${c.category} ${pct(c.share)}`).join(" \xB7 "));
    L.push("");
    L.push("| Domain | Category | Citations | Share |");
    L.push("|---|---|---|---|");
    for (const x of s.topDomains) L.push(`| ${x.domain} | ${x.category} | ${x.count} | ${pct(x.share, 1)} |`);
    if (s.topCompetitorPages.length) {
      L.push("");
      L.push("Competitor pages AI keeps citing:");
      for (const x of s.topCompetitorPages) L.push(`- ${x.count}\xD7 ${x.url}`);
    }
  } else L.push("_No citations captured._");
  if (s.sentimentThemes.length) {
    L.push("");
    L.push("## Sentiment themes");
    L.push("| Theme | Positive | Negative |");
    L.push("|---|---|---|");
    for (const t of s.sentimentThemes) L.push(`| ${t.theme} | ${t.positive} | ${t.negative} |`);
  }
  L.push("");
  L.push("---");
  L.push("_Metrics follow the public definitions used by Profound: each metric is computed per engine and averaged with equal weight; visibility excludes answers that name no brand; sentiment is claim-based (positive + negative = 100%). Generated by [GetFound](https://github.com/adhyAI/GetFound)._");
  return L.join("\n");
}

// src/report/diagnose.ts
var delta2 = (a, b) => a === null || b === null ? null : a - b;
function diagnose(db2, cfg, opts = {}) {
  const to = todayET();
  const win = opts.windowDays ?? 7;
  const from = opts.since ?? daysAgoET(win - 1);
  const bTo = daysAgoET(win);
  const bFrom = daysAgoET(2 * win - 1);
  const brand = cfg.brand.name;
  const now = loadRuns(db2, { from, to });
  const before = loadRuns(db2, { from: bFrom, to: bTo });
  const all = loadRuns(db2, { from: daysAgoET(60), to });
  const byDay = /* @__PURE__ */ new Map();
  for (const r of all) (byDay.get(r.runDate) ?? byDay.set(r.runDate, []).get(r.runDate)).push(r);
  const series = [...byDay.keys()].sort().map((d2) => visibility(byDay.get(d2), brand)).filter((v) => v !== null);
  const moves = series.slice(1).map((v, i) => Math.abs(v - series[i]));
  const normal = moves.length ? moves.reduce((a, b) => a + b, 0) / moves.length : null;
  const overallNow = visibility(now, brand), overallBefore = visibility(before, brand);
  const od = delta2(overallNow, overallBefore);
  const significant = od !== null && normal !== null ? Math.abs(od) > Math.max(normal * 1.5, 0.02) : od !== null && Math.abs(od) > 0.05;
  const engines = [...new Set([...now, ...before].map((r) => r.engine))].sort().map((e) => {
    const n = visibility(now.filter((r) => r.engine === e), brand), b = visibility(before.filter((r) => r.engine === e), brand);
    return { engine: e, now: n, before: b, delta: delta2(n, b) };
  });
  const moved = engines.filter((e) => e.delta !== null && Math.abs(e.delta) > 0.03);
  const scope = !moved.length ? "none" : moved.length === engines.length ? "all-engines" : moved.length === 1 ? "one-engine" : "several-engines";
  const topics = cfg.topics.map((t) => {
    const n = visibility(now.filter((r) => r.topicId === t.id), brand), b = visibility(before.filter((r) => r.topicId === t.id), brand);
    return { topicId: t.id, name: t.name, now: n, before: b, delta: delta2(n, b) };
  }).sort((a, b) => (a.delta ?? 0) - (b.delta ?? 0));
  const texts = new Map(db2.prepare(`SELECT id, text FROM prompts`).all().map((p) => [p.id, p.text]));
  const pids = [...new Set([...now, ...before].map((r) => r.promptId))];
  const prompts2 = pids.map((id) => {
    const nr = now.filter((r) => r.promptId === id), br = before.filter((r) => r.promptId === id);
    const n = visibility(nr, brand), b = visibility(br, brand);
    const enginesMoved = [...new Set(nr.map((r) => r.engine))].filter((e) => {
      const x = visibility(nr.filter((r) => r.engine === e), brand), y = visibility(br.filter((r) => r.engine === e), brand);
      return x !== null && y !== null && Math.abs(x - y) > 0.2;
    });
    return { promptId: id, text: texts.get(id) ?? "", topicId: nr[0]?.topicId ?? br[0]?.topicId ?? "", now: n, before: b, delta: delta2(n, b), enginesMoved };
  }).filter((p) => p.delta !== null).sort((a, b) => (a.delta ?? 0) - (b.delta ?? 0)).slice(0, 12);
  const count = (rs) => {
    const m = /* @__PURE__ */ new Map();
    for (const r of rs) for (const c of r.citations) (m.get(c.domain) ?? m.set(c.domain, { category: c.category, n: 0 }).get(c.domain)).n++;
    return m;
  };
  const cn = count(now), cb = count(before);
  const normN = now.length || 1, normB = before.length || 1;
  const citations = [.../* @__PURE__ */ new Set([...cn.keys(), ...cb.keys()])].map((domain) => {
    const a = (cb.get(domain)?.n ?? 0) / normB, b = (cn.get(domain)?.n ?? 0) / normN;
    return { domain, category: (cn.get(domain) ?? cb.get(domain)).category, before: a, now: b, delta: b - a };
  }).sort((a, b) => Math.abs(b.delta) - Math.abs(a.delta)).slice(0, 12);
  const diag = {
    window: { from, to },
    baseline: { from: bFrom, to: bTo },
    overall: { now: overallNow, before: overallBefore, delta: od, normalDailyMove: normal, significant },
    engines,
    topics,
    prompts: prompts2,
    citations,
    ownedCitationShare: { now: citationShare(now, "owned"), before: citationShare(before, "owned") },
    scope,
    text: ""
  };
  diag.text = renderDiagnosis(diag, cfg);
  return diag;
}
function renderDiagnosis(d2, cfg) {
  const L = [];
  const sign = (x) => x === null ? "\u2014" : `${x > 0 ? "+" : ""}${(x * 100).toFixed(1)} pts`;
  L.push(`Diagnosis for ${cfg.brand.name} \u2014 ${d2.window.from}\u2192${d2.window.to} vs ${d2.baseline.from}\u2192${d2.baseline.to}`);
  L.push(`Overall visibility ${pct(d2.overall.before)} \u2192 ${pct(d2.overall.now)} (${sign(d2.overall.delta)}). Normal daily movement \u2248 ${d2.overall.normalDailyMove === null ? "unknown" : (d2.overall.normalDailyMove * 100).toFixed(1) + " pts"}. ${d2.overall.significant ? "This move is larger than normal noise." : "This is within normal noise \u2014 do not react yet."}`);
  L.push("");
  L.push("1) Which platforms moved?");
  for (const e of d2.engines) L.push(`   ${e.engine.padEnd(11)} ${pct(e.before)} \u2192 ${pct(e.now)}  ${sign(e.delta)}`);
  L.push(`   Scope: ${d2.scope}${d2.scope === "one-engine" ? " \u2014 platform-specific (model/retrieval change on that engine is the likely cause)" : d2.scope === "all-engines" ? " \u2014 cross-platform (your content or the citation supply changed)" : ""}`);
  L.push("");
  L.push("2) Which topics fell furthest?");
  for (const t of d2.topics.slice(0, 5)) L.push(`   ${t.name.padEnd(28)} ${pct(t.before)} \u2192 ${pct(t.now)}  ${sign(t.delta)}`);
  L.push("");
  L.push("3) Which prompts changed?");
  for (const p of d2.prompts.slice(0, 8)) L.push(`   ${sign(p.delta).padStart(10)}  [${p.promptId}] ${p.text.slice(0, 80)}${p.enginesMoved.length ? `  (moved on ${p.enginesMoved.join(", ")})` : ""}`);
  L.push("");
  L.push("4) What changed in citations? (citations per run)");
  L.push(`   owned citation share ${pct(d2.ownedCitationShare.before)} \u2192 ${pct(d2.ownedCitationShare.now)}`);
  for (const c of d2.citations.slice(0, 8)) L.push(`   ${(c.delta > 0 ? "+" : "") + c.delta.toFixed(2)}  ${c.domain} (${c.category})`);
  L.push("");
  L.push("5) One platform or all? \u2192 " + d2.scope);
  L.push("");
  L.push("6) Root cause \u2192 action (pick one): create owned content \xB7 improve existing content \xB7 pursue earned media \xB7 accept structural limit.");
  L.push("   Run `getfound recommend` to turn the prompts above into briefs.");
  return L.join("\n");
}

// src/report/recommend.ts
init_load();
import fs4 from "fs";
import path5 from "path";
async function recommend(db2, cfg, opts = {}) {
  const from = opts.since ?? daysAgoET(13);
  const s = buildSummary(db2, cfg, { from, to: todayET() });
  const losing = promptBreakdown(db2, cfg, { from, to: todayET() }).slice(0, 40);
  const diag = diagnose(db2, cfg, {});
  const report = renderMarkdown(s);
  const prompt = `You are an AEO (Answer Engine Optimization) strategist. Using ONLY the data below, write a weekly action brief for the team at ${cfg.brand.name} (category: ${cfg.category}; site: ${cfg.brand.domains.join(", ") || "unknown"}).

Method (follow strictly):
- For each opportunity pick exactly one of four actions: CREATE owned content \xB7 IMPROVE existing content \xB7 EARN media/reviews/listicles \xB7 ACCEPT structural limit (and reallocate).
- Every brief must name: the target prompts (ids + text), the platforms where we lose, the competitor pages AI currently cites that we should study, the owner (product marketing = landing pages/messaging; product = integration docs; content = blog/category authority; partnerships = partner pages; PR = press; customer success = reviews/case studies), and a measurable check (which prompts/metric should move, expecting impact 2\u20134 weeks after publishing).
- On-page guidance when relevant: put a direct answer in the title and first line, a one-sentence definition, a reusable summary line AI can lift verbatim, dated/fresh content, named entities (the brand next to the claim), FAQ-style sections, schema markup.
- Off-page: reviews (G2/Capterra), best-of listicles on the domains that are cited most, PR on cited publishers, consistency of the brand description across the web.
- Be concrete and skeptical. If the data is too thin (few days or few runs), say so and recommend what to collect.
- Output Markdown with sections: Summary (3 bullets with numbers), Top 5 opportunities (each with the fields above), Config hygiene (unmapped brands to add/exclude, prompts to fix), Next week's checklist.

=== DASHBOARD ===
${report}

=== ALL PROMPTS, LOWEST VISIBILITY FIRST (prompt id \xB7 type \xB7 visibility \xB7 brands AI named) ===
${losing.map((p2) => `- [${p2.promptId}] (${p2.type}) ${p2.text} \u2192 ${p2.visibility === null ? "no brands" : (p2.visibility * 100).toFixed(0) + "%"}; named: ${p2.brandsSeen.join(", ") || "none"}`).join("\n") || "(none)"}

=== DROP DIAGNOSIS ===
${diag.text}
`;
  const md = await askClaude(prompt, { model: cfg.llm.model, maxTokens: 6e3 });
  const out = `# AEO weekly brief \u2014 ${cfg.brand.name} \u2014 ${todayET()}

${md.trim()}
`;
  let p;
  if (opts.write !== false) {
    const dir = path5.join(dataDir(), "briefs");
    fs4.mkdirSync(dir, { recursive: true });
    p = path5.join(dir, `${todayET()}.md`);
    fs4.writeFileSync(p, out, "utf8");
  }
  return { markdown: out, path: p };
}

// src/init.ts
init_schema();
async function fetchSiteText(url, maxPages = 4) {
  const base = new URL(url);
  const seen = /* @__PURE__ */ new Set();
  const out = [];
  const queue = [base.toString()];
  while (queue.length && out.length < maxPages) {
    const u = queue.shift();
    if (seen.has(u)) continue;
    seen.add(u);
    try {
      const r = await fetch(u, { headers: { "user-agent": "Mozilla/5.0 (compatible; GetFound/0.1; +https://github.com/adhyAI/GetFound)" }, signal: AbortSignal.timeout(15e3), redirect: "follow" });
      if (!r.ok) continue;
      const html = await r.text();
      out.push({ url: u, text: htmlToText(html).slice(0, 12e3) });
      if (out.length === 1) {
        const links = [...html.matchAll(/href="([^"#?]+)"/g)].map((m) => m[1]);
        for (const l of links) {
          try {
            const abs = new URL(l, base);
            if (abs.hostname === base.hostname && /pricing|features|product|about|solutions|integrations|customers|compare/i.test(abs.pathname)) queue.push(abs.toString());
          } catch {
          }
        }
      }
    } catch {
    }
  }
  return out;
}
function htmlToText(html) {
  return html.replace(/<script[\s\S]*?<\/script>/gi, " ").replace(/<style[\s\S]*?<\/style>/gi, " ").replace(/<noscript[\s\S]*?<\/noscript>/gi, " ").replace(/<\/(p|div|h\d|li|br|section|article|tr)>/gi, "\n").replace(/<[^>]+>/g, " ").replace(/&nbsp;/g, " ").replace(/&amp;/g, "&").replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/[ \t]+/g, " ").replace(/\n\s*\n+/g, "\n").trim();
}
async function proposeConfig(url, model, hints = {}) {
  const pages = await fetchSiteText(url);
  const domain = new URL(url).hostname.replace(/^www\./, "");
  const prompt = `You are setting up Answer Engine Optimization tracking for the company whose website text is below.

Return ONLY JSON matching:
{
  "category": "one line: the market category a buyer would name, e.g. 'project management software for agencies'",
  "brand": {"name": "canonical brand name", "aliases": ["other spellings/short forms people and AI use"], "domains": ["${domain}", "other owned domains if obvious"]},
  "competitors": [{"name": "...", "aliases": [], "domains": ["competitor.com"]}],   // 4\u20136 direct competitors an AI would name in this category
  "topics": [{"id": "kebab-case", "name": "Topic name", "attributes": ["what we want AI to say about us in this topic \u2014 2\u20134 concrete attributes"]}],  // 5\u20138 topics: the jobs/use-cases buyers ask AI about, not features
  "personas": [{"id": "kebab", "name": "...", "description": "First person, 1\u20132 sentences, with motivations and pain points. e.g. 'I run a 12-person design agency and I am tired of tools that need an admin.'"}]  // exactly 2
}
${hints.brandName ? `The brand is "${hints.brandName}".` : ""}
${hints.competitors?.length ? `Known competitors to include: ${hints.competitors.join(", ")}.` : ""}

WEBSITE TEXT:
${pages.map((p) => `--- ${p.url}
${p.text}`).join("\n\n").slice(0, 4e4) || "(could not fetch the site \u2014 infer from the domain name " + domain + ")"}`;
  const proposed = await askClaudeJson(prompt, { model, maxTokens: 4e3 });
  return ConfigSchema.parse({
    category: proposed.category,
    brand: { ...proposed.brand, domains: [.../* @__PURE__ */ new Set([domain, ...proposed.brand.domains ?? []])] },
    competitors: (proposed.competitors ?? []).slice(0, 8),
    topics: (proposed.topics ?? []).slice(0, 10).map((t) => ({ ...t, id: slug(t.id || t.name) })),
    personas: (proposed.personas ?? []).slice(0, 3).map((p) => ({ ...p, id: slug(p.id || p.name) }))
  });
}
function slug(s) {
  return s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 40);
}
function minimalConfig(brandName, domain, category) {
  return ConfigSchema.parse({
    category,
    brand: { name: brandName, aliases: [], domains: [domain] },
    competitors: [],
    topics: [{ id: "core", name: `${category} \u2014 core`, attributes: [] }]
  });
}

// src/gtm/cli.ts
init_load();
import fs5 from "fs";
import path6 from "path";
import pc2 from "picocolors";

// src/gtm/site-audit.ts
init_html();
var AI_BOTS = ["OAI-SearchBot", "ChatGPT-User", "PerplexityBot", "Claude-SearchBot", "Googlebot", "Bingbot"];
async function siteAudit(siteUrl, opts = {}) {
  const get = opts.fetcher ?? httpFetcher;
  const say = opts.onProgress ?? (() => {
  });
  const MAX = opts.max ?? 60;
  const MAX_ALL = opts.maxAll ?? 1e3;
  const start = safeUrl(/^https?:/i.test(siteUrl) ? siteUrl : `https://${siteUrl}`);
  if (!start) throw new Error(`Not a URL: ${siteUrl}`);
  const O = start.origin;
  const host = start.host;
  const local = (u) => {
    if (!u) return null;
    const x = safeUrl(u.trim(), O);
    if (!x) return null;
    return bareHost(x.host) === bareHost(host) ? O + x.pathname + x.search : null;
  };
  say("robots.txt");
  const robots = await get(O + "/robots.txt");
  const declared = (robots.body.match(/^sitemap:\s*(\S+)/gim) || []).map((l) => l.replace(/^sitemap:\s*/i, "").trim());
  const robotsBlocksAiCrawlers = [];
  if (robots.status === 200) {
    const { Robots: Robots2 } = await Promise.resolve().then(() => (init_html(), html_exports));
    const rp = new Robots2(robots.body);
    for (const b of AI_BOTS) if (!rp.canFetch(b, "/")) robotsBlocksAiCrawlers.push(b);
  }
  say("sitemap");
  const entries = [];
  let queue = (declared.length ? declared : [O + "/sitemap.xml"]).map((u) => safeUrl(u, O)?.href ?? null).filter((x) => !!x);
  const seen = /* @__PURE__ */ new Set();
  let sitemapFound = false;
  while (queue.length && seen.size < 15) {
    const m = queue.shift();
    if (seen.has(m)) continue;
    seen.add(m);
    const x = await get(m);
    if (x.status !== 200 || !/<(urlset|sitemapindex)/i.test(x.body)) continue;
    sitemapFound = true;
    for (const sm of x.body.matchAll(/<sitemap>[\s\S]*?<loc>\s*([^<\s]+)\s*<\/loc>[\s\S]*?<\/sitemap>/gi)) queue.push(sm[1]);
    for (const u of x.body.matchAll(/<url>([\s\S]*?)<\/url>/gi)) {
      const loc = u[1].match(/<loc>\s*([^<\s]+)\s*<\/loc>/i)?.[1];
      if (!loc) continue;
      const mod = (u[1].match(/<lastmod>\s*([^<\s]+)\s*<\/lastmod>/i)?.[1] || "").slice(0, 10);
      entries.push({ raw: loc, mod, host: safeUrl(loc, O)?.host ?? "" });
    }
  }
  const notChecked = [];
  if (!sitemapFound) {
    say("no sitemap: crawling homepage links");
    const home2 = await get(O + "/");
    const info = parsePage(home2.body, O + "/");
    for (const l of info.links) {
      const u = local(l.href);
      if (u && !entries.some((e) => local(e.raw) === u)) entries.push({ raw: u, mod: "", host });
    }
    notChecked.push("No sitemap was found, so the whole-site counts cover only pages linked from the homepage.");
  }
  const sec = (p) => "/" + (p.split("/")[1] || "");
  const groups = {};
  for (const e of entries) {
    const u = local(e.raw);
    if (!u) continue;
    const p = safeUrl(u).pathname;
    (groups[sec(p)] ||= []).push(u);
  }
  const pick = [O + "/"];
  let round = 0;
  while (pick.length < Math.min(MAX, entries.length + 1) && round < 500) {
    for (const g of Object.values(groups)) if (g[round] && pick.length < MAX && !pick.includes(g[round])) pick.push(g[round]);
    round++;
  }
  const all = Array.from(new Set(entries.map((e) => local(e.raw)).filter((x) => !!x))).slice(0, MAX_ALL);
  say(`status check of ${all.length} addresses`);
  const light = await mapLimit(all, 8, async (u) => {
    const r = await get(u);
    const canon = r.status === 200 ? parsePage(r.body.slice(0, 2e5), u).canonical : "";
    return { p: safeUrl(u).pathname, s: r.status, canon };
  });
  const path8 = (h) => (safeUrl(h, O)?.pathname ?? "").replace(/\/$/, "");
  const tallyL = (f) => {
    const l = light.filter(f);
    return { n: l.length, examples: l.slice(0, 6).map((z2) => z2.p) };
  };
  say(`reading ${pick.length} pages`);
  const deep = opts.deepFetcher ?? get;
  const pages = await mapLimit(pick, opts.deepFetcher ? 1 : 6, async (u) => {
    const r = await deep(u);
    const info = parsePage(r.body, u);
    return {
      ...info,
      path: safeUrl(u).pathname,
      status: r.status,
      end: r.redirected ? safeUrl(r.url)?.pathname ?? "" : "",
      noindex: /noindex/i.test(info.robotsMeta + " " + r.xRobots),
      internalLinks: info.links.filter((l) => l.internal).length,
      outboundLinks: info.links.filter((l) => !l.internal).length
    };
  });
  const ok = (z2) => z2.status === 200 && !z2.noindex;
  const names = (f) => {
    const l = pages.filter(f);
    return { n: l.length, examples: l.slice(0, 6).map((z2) => z2.path) };
  };
  const dup = (key) => {
    const m = {};
    for (const z2 of pages) {
      const v = key(z2);
      if (z2.status === 200 && v) (m[v] ||= []).push(z2.path);
    }
    return Object.entries(m).filter(([, v]) => v.length > 1).map(([v, l]) => ({ value: v.slice(0, 90), n: l.length, examples: l.slice(0, 5) }));
  };
  const mods = entries.map((e) => e.mod).filter(Boolean).sort();
  const home = pages[0];
  const problems = {
    notOk: names((z2) => z2.status !== 200),
    redirects: names((z2) => !!z2.end && z2.end !== z2.path),
    noindex: names((z2) => z2.noindex),
    noCanonical: names((z2) => ok(z2) && !z2.canonical),
    canonicalElsewhere: names((z2) => ok(z2) && !!z2.canonical && path8(z2.canonical) !== z2.path.replace(/\/$/, "")),
    noTitle: names((z2) => ok(z2) && !z2.title),
    noDescription: names((z2) => ok(z2) && !z2.description),
    h1NotOne: names((z2) => ok(z2) && z2.h1 !== 1),
    thinUnder250Words: names((z2) => ok(z2) && z2.words < 250),
    emptyWithoutJs: names((z2) => ok(z2) && z2.words < 40),
    imagesWithoutAlt: names((z2) => z2.imagesWithoutAlt > 0),
    noOutgoingSources: names((z2) => ok(z2) && z2.outboundLinks === 0),
    fewInternalLinks: names((z2) => ok(z2) && z2.internalLinks < 3),
    invalidJsonLd: names((z2) => z2.invalidJsonLd)
  };
  const duplicates = { title: dup((z2) => z2.title), description: dup((z2) => z2.description), opening: dup((z2) => z2.text.slice(0, 1500)) };
  const answerReady = {
    withTable: names((z2) => z2.tables > 0),
    dated: names((z2) => ok(z2) && z2.dated),
    withAuthor: names((z2) => ok(z2) && z2.author),
    withImages: names((z2) => z2.images > 0)
  };
  const schema = {};
  for (const z2 of pages) for (const t of z2.jsonLdTypes) schema[t] = (schema[t] || 0) + 1;
  const report = {
    site: O,
    checked: (/* @__PURE__ */ new Date()).toISOString().slice(0, 10),
    robotsStatus: robots.status,
    robotsBlocksAiCrawlers,
    sitemapsDeclared: declared,
    sitemapFound,
    sitemapUrls: entries.length,
    hostMismatch: { sitemap: entries.filter((e) => e.host && e.host !== host).length, canonical: names((z2) => !!z2.canonical && (safeUrl(z2.canonical, O)?.host ?? host) !== host) },
    sections: Object.fromEntries(Object.entries(groups).map(([k, v]) => [k, v.length])),
    newest: mods.at(-1) || null,
    oldest: mods[0] || null,
    distinctDates: new Set(mods).size,
    wholeSitemap: {
      checked: light.length,
      notOk: tallyL((z2) => z2.s !== 200),
      canonicalIsHome: tallyL((z2) => z2.s === 200 && !!z2.canon && !path8(z2.canon) && !!path8(z2.p)),
      canonicalOtherPage: tallyL((z2) => z2.s === 200 && !!z2.canon && !!path8(z2.canon) && path8(z2.canon) !== path8(z2.p))
    },
    sampled: pages.length,
    problems,
    duplicates,
    answerReady,
    schema,
    homepage: { title: home?.title ?? "", description: home?.description ?? "", h1: (home?.headings ?? []).filter((h) => h.level === 1).map((h) => h.text), text: (home?.text ?? "").slice(0, 1200) },
    sample: pages.map((z2) => ({ path: z2.path, status: z2.status, words: z2.words, h1: z2.h1, internalLinks: z2.internalLinks, outboundLinks: z2.outboundLinks, title: z2.title.slice(0, 70) })),
    issues: [],
    good: [],
    notChecked: [
      ...notChecked,
      "Whether pages are really indexed: only Google Search Console and Bing Webmaster Tools show that. A site search is a hint, not proof.",
      "Author and date flags are text matches on the raw HTML.",
      "Pages that need JavaScript to show their text: re-run with --render to read them through Chrome."
    ]
  };
  report.issues = rankIssues(report);
  report.good = goodThings(report);
  return report;
}
var LEVELS = { 1: "Reachable", 2: "One address", 3: "Indexed", 4: "Readable", 5: "Distinct", 6: "Useful", 7: "Convincing" };
function rankIssues(r) {
  const out = [];
  const add = (level, problem, t, why, fix, examples = []) => {
    const count = typeof t === "number" ? t : t.n;
    if (!count) return;
    out.push({ level, levelName: LEVELS[level], problem, count, examples: typeof t === "number" ? examples : t.examples, why, fix });
  };
  if (r.robotsStatus >= 500 || r.robotsStatus === 0) add(1, `robots.txt answers ${r.robotsStatus || "nothing"}`, 1, "Crawlers that cannot read robots.txt may stay away from the whole site.", "Serve a plain robots.txt with status 200.");
  add(1, "robots.txt blocks search or AI crawlers", r.robotsBlocksAiCrawlers.length, "Blocked crawlers cannot cite you: " + r.robotsBlocksAiCrawlers.join(", ") + ".", "Allow Googlebot, Bingbot, OAI-SearchBot, PerplexityBot and Claude-SearchBot. Training crawlers (GPTBot, Google-Extended) are a separate choice.", r.robotsBlocksAiCrawlers);
  add(1, "sitemap addresses that do not answer 200", r.wholeSitemap.notOk, "Dead or redirecting sitemap entries waste crawl budget and signal neglect.", "Regenerate the sitemap from live pages only; remove or redirect the dead ones.");
  if (!r.sitemapFound) add(1, "no sitemap found", 1, "Search engines discover pages slower and may miss some.", "Publish /sitemap.xml with true lastmod dates and declare it in robots.txt.");
  add(2, "sitemap uses a different host than the live site", r.hostMismatch.sitemap, "www and non-www mixed: engines split signals between two addresses.", "Pick one host, 301 the other, regenerate the sitemap on the chosen host.");
  add(2, "canonical points to another host", r.hostMismatch.canonical, "The page tells engines its official copy lives elsewhere.", "Canonical must use the chosen host.");
  add(2, "canonical points to the homepage", r.wholeSitemap.canonicalIsHome, "Engines will index the homepage instead of these pages.", "Each page's canonical must be its own address.");
  add(2, "canonical points to another page", r.wholeSitemap.canonicalOtherPage, "These pages give their ranking to a different page.", "Check each: intended (duplicate) or a template bug.");
  add(2, "pages that redirect", r.problems.redirects, "Internal links and sitemap entries should point at the final address.", "Update links and sitemap to the destination.");
  add(3, "pages marked noindex", r.problems.noindex, "They will never appear in Google or in AI answers that search the web.", "Remove noindex unless intentional.");
  add(4, "pages empty without JavaScript", r.problems.emptyWithoutJs, "Crawlers that do not run scripts see nothing to index or quote.", "Render text on the server or pre-render; re-check with --render to confirm.");
  add(5, "duplicate titles", r.duplicates.title.reduce((n, d2) => n + d2.n, 0), "Engines cannot tell the pages apart.", "One title per page saying what only it answers.", r.duplicates.title.flatMap((d2) => d2.examples).slice(0, 6));
  add(5, "duplicate descriptions", r.duplicates.description.reduce((n, d2) => n + d2.n, 0), "Same snippet everywhere, nothing to choose.", "Write a description that reads like the page's answer.", r.duplicates.description.flatMap((d2) => d2.examples).slice(0, 6));
  add(5, "identical openings", r.duplicates.opening.reduce((n, d2) => n + d2.n, 0), "Boilerplate before the content looks like thin or scaled pages.", "Start each page with its own answer.", r.duplicates.opening.flatMap((d2) => d2.examples).slice(0, 6));
  add(5, "no title", r.problems.noTitle, "Nothing to show in results.", "Add a title under about 60 characters.");
  add(5, "no meta description", r.problems.noDescription, "Engines pick a random snippet.", "Add a 70\u2013165 character description.");
  add(5, "not exactly one H1", r.problems.h1NotOne, "The page does not say what it is about.", "One H1 that states the question the page answers.");
  add(5, "thin pages under 250 words", r.problems.thinUnder250Words, "Little to cite; many thin pages read as scaled content.", "Merge, expand with something original, or noindex.");
  add(5, "no canonical tag", r.problems.noCanonical, "Parameters and mirrors can split the page.", "Add a self-referencing canonical.");
  add(6, "no outgoing sources", r.problems.noOutgoingSources, "Pages that name no sources are trusted less by readers and engines.", "Link every number to where it came from.");
  add(6, "fewer than three internal links", r.problems.fewInternalLinks, "Pages with few links in are found and crawled less.", "Link related pages to each other and to the page that sells.");
  add(6, "images without alt text", r.problems.imagesWithoutAlt, "Pictures that say nothing to engines or screen readers.", "Alt text that says what the picture shows.");
  if (r.sampled && r.answerReady.dated.n < r.sampled / 2) add(6, "most pages carry no visible date", r.sampled - r.answerReady.dated.n, "Answer engines prefer dated, current pages.", "Show a real published/updated date and keep it true.");
  if (r.sampled && r.answerReady.withAuthor.n < r.sampled / 2) add(6, "most pages carry no author", r.sampled - r.answerReady.withAuthor.n, "No one to believe.", "Name an author with a reason to be believed; add an author page.");
  add(6, "invalid JSON-LD", r.problems.invalidJsonLd, "Broken structured data is ignored.", "Validate the JSON.");
  return out.sort((a, b) => a.level - b.level || b.count - a.count).slice(0, 12);
}
function goodThings(r) {
  const g = [];
  if (r.robotsStatus === 200 && !r.robotsBlocksAiCrawlers.length) g.push("robots.txt is served and allows search and AI crawlers");
  if (r.sitemapFound && r.wholeSitemap.notOk.n === 0) g.push(`sitemap found with ${r.sitemapUrls} addresses, all answering 200`);
  if (r.sampled && r.problems.noTitle.n === 0 && r.problems.noDescription.n === 0) g.push("every sampled page has its own title and description");
  if (r.duplicates.title.length === 0 && r.sampled > 1) g.push("no duplicate titles in the sample");
  if (r.answerReady.withTable.n) g.push(`${r.answerReady.withTable.n} sampled pages use real tables`);
  if (Object.keys(r.schema).length) g.push("structured data present: " + Object.entries(r.schema).map(([k, v]) => `${k} (${v})`).join(", "));
  if (r.distinctDates > 3) g.push(`sitemap dates vary (${r.distinctDates} distinct), so lastmod looks real`);
  return g;
}
function renderAudit(r) {
  const L = [];
  L.push(`# Site audit: ${r.site} (${r.checked})`);
  L.push("");
  const top = r.issues[0];
  L.push(top ? `**Verdict:** the biggest problem is at level ${top.level} (${top.levelName}): ${top.problem} on ${top.count} page(s). Fix levels 1\u20132 before anything below them.` : "**Verdict:** no structural problems found in the sample; work on usefulness and conversion.");
  L.push("");
  L.push(`Sitemap: ${r.sitemapFound ? `${r.sitemapUrls} addresses, ${r.wholeSitemap.checked} status-checked` : "none found"}. Sample read in depth: ${r.sampled}. robots.txt: ${r.robotsStatus}.`);
  if (r.newest) L.push(`Sitemap dates: ${r.oldest} \u2192 ${r.newest} (${r.distinctDates} distinct).`);
  L.push("");
  if (r.issues.length) {
    L.push("| # | Level | Problem | Pages | Why it matters | Exact fix | Examples |");
    L.push("| --- | --- | --- | --- | --- | --- | --- |");
    r.issues.forEach((i, n) => L.push(`| ${n + 1} | ${i.level} ${i.levelName} | ${i.problem} | ${i.count} | ${i.why} | ${i.fix} | ${i.examples.slice(0, 3).join(", ")} |`));
    L.push("");
  }
  L.push("**Already good (do not break):** " + (r.good.length ? r.good.join("; ") : "nothing stood out") + ".");
  L.push("");
  L.push("**Read the homepage as a buyer** (who is it for, what do they get, why believe it, what to do next):");
  L.push(`- Title: ${r.homepage.title || "(none)"}`);
  L.push(`- Description: ${r.homepage.description || "(none)"}`);
  L.push(`- H1: ${r.homepage.h1.join(" | ") || "(none)"}`);
  L.push(`- First words: ${r.homepage.text.slice(0, 400).replace(/\n/g, " ")}`);
  L.push("");
  L.push("**Not checked:** " + r.notChecked.join(" "));
  L.push("");
  L.push("Sections: " + Object.entries(r.sections).map(([k, v]) => `${k} (${v})`).join(", "));
  return L.join("\n");
}

// src/gtm/page-check.ts
init_html();
var AI_BOTS2 = ["OAI-SearchBot", "ChatGPT-User", "PerplexityBot", "Claude-SearchBot", "Googlebot", "Bingbot"];
var VAGUE = /* @__PURE__ */ new Set(["overview", "details", "more", "introduction", "summary", "features", "benefits", "conclusion", "about", "learn more", "why us", "solutions"]);
function checkHtml(html, url) {
  const info = parsePage(html, url);
  const fetched = [];
  const lifted = [];
  const chosenNotes = [];
  if (/noindex/i.test(info.robotsMeta)) fetched.push("marked noindex");
  const wordsUnderHeadings = info.headings.reduce((n, h) => n + (h.body ? h.body.split(/\s+/).length : 0), 0);
  if (wordsUnderHeadings < 150) fetched.push(`only ${wordsUnderHeadings} words under headings in the raw HTML; the text may need scripts to appear`);
  if (info.h1 !== 1) lifted.push(`does not have exactly one main heading (${info.h1})`);
  for (const h of info.headings) {
    if (!h.text) continue;
    if (VAGUE.has(h.text.toLowerCase().replace(/[ .:?!]+$/, ""))) lifted.push(`vague heading: "${h.text}"`);
    if (h.level === 2 && !h.body) lifted.push(`nothing under "${h.text}"`);
    const first = h.body.split("\n").find((x) => x.split(/\s+/).length > 3) ?? "";
    const sentence = first.split(/(?<=[.!?])\s/)[0] ?? "";
    if (h.level === 2 && sentence.split(/\s+/).length > 30) lifted.push(`first sentence over 30 words under "${h.text}"`);
    if (h.level === 2 && h.text.length > 90) lifted.push(`heading over 90 characters: "${h.text.slice(0, 60)}\u2026"`);
  }
  if (!info.tables) lifted.push("no table (fine unless the page compares things)");
  if (!/\d/.test(info.text)) lifted.push("no numbers anywhere: nothing specific to lift");
  if (!info.title) chosenNotes.push("no title");
  else if (info.title.length > 65) chosenNotes.push(`title is ${info.title.length} characters and may be cut off`);
  if (!info.description) chosenNotes.push("no meta description");
  else if (info.description.length < 70 || info.description.length > 165) chosenNotes.push(`description is ${info.description.length} characters; aim for 70 to 165`);
  const outbound = info.links.filter((l) => !l.internal).length;
  if (!outbound) chosenNotes.push("no outside sources linked");
  if (!info.dated) chosenNotes.push("no visible date");
  if (!info.author) chosenNotes.push("no author");
  return { info, fetched, lifted, chosenNotes };
}
async function pageCheck(url, fetcher = httpFetcher) {
  const u = safeUrl(/^https?:/i.test(url) ? url : `https://${url}`);
  if (!u) throw new Error(`Not a URL: ${url}`);
  const r = await fetcher(u.href);
  const local = ["localhost", "127.0.0.1"].includes(u.hostname);
  const base = { url: u.href, status: r.status, local, fetched: [], chosen: { title: "", description: "", outboundSources: 0, dated: false, notes: [] }, lifted: [], words: 0, headings: 0, tables: 0, ok: false };
  if (r.status !== 200) {
    base.fetched.push(`the page answers ${r.status || "nothing"}${r.error ? ` (${r.error})` : ""}. Nothing else matters until it is live.`);
    return base;
  }
  const { info, fetched, lifted, chosenNotes } = checkHtml(r.body, u.href);
  const robotsRes = await fetcher(u.origin + "/robots.txt");
  if (robotsRes.status === 200) {
    const rp = new Robots(robotsRes.body);
    const blocked = AI_BOTS2.filter((b) => !rp.canFetch(b, u.pathname + u.search));
    if (blocked.length) fetched.unshift("robots.txt blocks " + blocked.join(", "));
  } else if (robotsRes.status >= 500) fetched.unshift(`robots.txt answers ${robotsRes.status}, so crawlers may stay away`);
  if (/noindex/i.test(r.xRobots)) fetched.push("noindex in the response headers");
  if (info.canonical) {
    const c = safeUrl(info.canonical, u.href);
    if (c && c.pathname.replace(/\/$/, "") !== u.pathname.replace(/\/$/, "")) fetched.push(`canonical points to ${info.canonical}`);
  }
  if (r.redirected && r.url !== u.href) fetched.push(`redirects to ${r.url}; link and submit the final address`);
  return {
    ...base,
    fetched,
    chosen: { title: info.title, description: info.description, outboundSources: info.links.filter((l) => !l.internal).length, dated: info.dated, notes: chosenNotes },
    lifted,
    words: info.words,
    headings: info.headings.length,
    tables: info.tables,
    ok: fetched.length === 0
  };
}
function renderPageCheck(r) {
  const L = [r.url];
  if (r.local) L.push("  This is a local copy. Check the public address too.");
  if (r.status !== 200) {
    L.push(`  Fetched: NO. ${r.fetched[0]}`);
    return L.join("\n");
  }
  L.push("  Fetched: " + (r.fetched.length ? "CHECK" : "yes"));
  for (const x of r.fetched) L.push(`    - ${x}`);
  L.push(`  Chosen: judge this yourself against the pages engines cite today. Title: ${JSON.stringify(r.chosen.title)}. Description: ${JSON.stringify(r.chosen.description)}. ${r.chosen.outboundSources} outside sources, ${r.chosen.dated ? "dated" : "no date"}.`);
  for (const x of r.chosen.notes) L.push(`    - ${x}`);
  L.push(`  Lifted: ${r.words} words, ${r.headings} headings, ${r.tables} table(s)`);
  for (const x of r.lifted) L.push(`    - ${x}`);
  return L.join("\n");
}

// src/gtm/csv.ts
function parseCsv(text) {
  const rows = [];
  let row = [];
  let cell = "";
  let quoted = false;
  const s = text.replace(/^\uFEFF/, "");
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (quoted) {
      if (c === '"') {
        if (s[i + 1] === '"') {
          cell += '"';
          i++;
        } else quoted = false;
      } else cell += c;
    } else if (c === '"') quoted = true;
    else if (c === ",") {
      row.push(cell);
      cell = "";
    } else if (c === "\n" || c === "\r") {
      if (c === "\r" && s[i + 1] === "\n") i++;
      row.push(cell);
      cell = "";
      if (row.some((x) => x.trim() !== "")) rows.push(row);
      row = [];
    } else cell += c;
  }
  if (cell !== "" || row.length) {
    row.push(cell);
    if (row.some((x) => x.trim() !== "")) rows.push(row);
  }
  return rows;
}
function csvObjects(text) {
  const rows = parseCsv(text);
  if (!rows.length) return [];
  const header = rows[0].map((h) => h.trim().toLowerCase());
  return rows.slice(1).map((r) => Object.fromEntries(header.map((h, i) => [h, (r[i] ?? "").trim()])));
}

// src/gtm/questions.ts
var num2 = (v, name, q) => {
  if (v === void 0 || v === null || String(v).trim() === "") return null;
  const n = Number(v);
  if (!Number.isFinite(n) || n < 0 || n > 5) throw new Error(`${name} must be 0 to 5: ${q}`);
  return n;
};
function rankQuestions(rows) {
  const scored = rows.map((r) => {
    const q = String(r.question ?? "").trim();
    if (!q) throw new Error("A row has no question");
    const fit = num2(r.fit, "fit", q);
    const proof = num2(r.proof, "proof", q);
    const win = num2(r.win, "win", q);
    const demand = num2(r.demand, "demand", q);
    if (fit === null || proof === null || win === null) throw new Error(`Missing fit, proof or win: ${q}`);
    let pts = 2 * fit + proof + win;
    let top = 20;
    if (demand !== null) {
      pts += demand;
      top = 25;
    }
    const why = fit < 3 ? "fit under 3" : proof < 2 ? "nothing original yet" : "";
    return { ...r, question: q, fit, proof, win, demand, score: Math.round(100 * pts / top), verdict: why ? "skip" : "write", why, rank: 0 };
  });
  scored.sort((a, b) => a.verdict === b.verdict ? b.score - a.score : a.verdict === "write" ? -1 : 1);
  return scored.map((r, i) => ({ ...r, rank: i + 1 }));
}
function parseQuestionsCsv(text) {
  return csvObjects(text).map((r) => ({ ...r, question: r.question ?? "", fit: Number(r.fit), proof: Number(r.proof), win: Number(r.win), demand: r.demand === "" || r.demand === void 0 ? null : Number(r.demand) }));
}
function renderRanking(rows) {
  const L = ["| Rank | Score | Question | Demand | Verdict |", "| --- | --- | --- | --- | --- |"];
  for (const r of rows) L.push(`| ${r.rank} | ${r.score} | ${r.question} | ${r.demand == null ? "unknown" : `${r.demand}/5`} | ${r.verdict === "write" ? "Write" : "Skip: " + r.why} |`);
  const write = rows.filter((r) => r.verdict === "write");
  L.push("");
  L.push(write.length ? `Start with: ${write.slice(0, 3).map((r) => `"${r.question}"`).join(", ")}.` : "Nothing clears the bar yet: raise fit (ask the real buyer) or get something original (a count, a test, a price check).");
  return L.join("\n");
}

// src/gtm/performance.ts
function parseSearchConsoleCsv(text) {
  const rows = parseCsv(text);
  if (!rows.length) throw new Error("Empty CSV");
  const h = rows[0].map((x) => x.trim().toLowerCase());
  const ix = (k) => h.findIndex((x) => x.startsWith(k));
  const ci = ix("clicks");
  const ii = ix("impressions");
  const pi = ix("position");
  if (ci < 0 || ii < 0 || pi < 0) throw new Error("Need Clicks, Impressions and Position columns. In Search Console, turn on all four boxes before exporting.");
  const n = (s) => Number((s ?? "").replace(/,/g, "").replace(/%$/, "") || 0);
  const out = /* @__PURE__ */ new Map();
  for (const r of rows.slice(1)) if (r[0]) out.set(r[0], { clicks: n(r[ci]), impressions: n(r[ii]), position: n(r[pi]) });
  return out;
}
function searchPerformance(nowCsv, beforeCsv, min = 100) {
  const now = parseSearchConsoleCsv(nowCsv);
  const old = beforeCsv ? parseSearchConsoleCsv(beforeCsv) : /* @__PURE__ */ new Map();
  const buckets = {
    "Falling: refresh": [],
    "Close: improve first": [],
    "Seen but not clicked: fix the title or offer": [],
    "Relevant but weak: add proof and links": [],
    "Working: leave alone": [],
    "Too early to judge": []
  };
  for (const [k, v] of now) {
    const o = old.get(k) ?? { clicks: 0, impressions: 0, position: 0 };
    const ctr = v.impressions ? v.clicks / v.impressions : 0;
    let b;
    if (o.impressions >= min && v.impressions < 0.7 * o.impressions && (o.clicks < 10 || v.clicks < 0.7 * o.clicks)) b = "Falling: refresh";
    else if (v.impressions < min) b = "Too early to judge";
    else if (v.position >= 4 && v.position <= 15) b = "Close: improve first";
    else if (v.position > 15) b = "Relevant but weak: add proof and links";
    else if (ctr < 0.02) b = "Seen but not clicked: fix the title or offer";
    else b = "Working: leave alone";
    buckets[b].push({ key: k, clicks: v.clicks, impressions: v.impressions, position: v.position, impressionsBefore: o.impressions, clicksBefore: o.clicks });
  }
  for (const [k, o] of old) if (!now.has(k) && o.impressions >= min) buckets["Falling: refresh"].push({ key: k, clicks: 0, impressions: 0, position: 0, impressionsBefore: o.impressions, clicksBefore: o.clicks });
  for (const l of Object.values(buckets)) l.sort((a, b) => Math.max(b.impressions, b.impressionsBefore) - Math.max(a.impressions, a.impressionsBefore));
  const sum = (m, f) => Array.from(m.values()).reduce((s, v) => s + v[f], 0);
  return {
    totals: { clicks: sum(now, "clicks"), impressions: sum(now, "impressions"), ...beforeCsv ? { clicksBefore: sum(old, "clicks"), impressionsBefore: sum(old, "impressions") } : {} },
    buckets,
    min
  };
}
function renderPerformance(r) {
  const L = [];
  L.push(`**Total:** ${r.totals.clicks.toFixed(0)} clicks, ${r.totals.impressions.toFixed(0)} impressions` + (r.totals.clicksBefore !== void 0 ? `. Before: ${r.totals.clicksBefore.toFixed(0)} clicks, ${r.totals.impressionsBefore.toFixed(0)} impressions` : ""));
  for (const [name, l] of Object.entries(r.buckets)) {
    if (!l.length) continue;
    L.push("", `### ${name} (${l.length})`);
    if (name === "Too early to judge") {
      L.push(`Fewer than ${r.min} impressions each.`);
      continue;
    }
    L.push("| Page or query | Impressions | Clicks | Position | Impressions before |", "| --- | --- | --- | --- | --- |");
    for (const x of l.slice(0, 15)) L.push(`| ${x.key} | ${x.impressions.toFixed(0)} | ${x.clicks.toFixed(0)} | ${x.position ? x.position.toFixed(1) : "gone"} | ${x.impressionsBefore ? x.impressionsBefore.toFixed(0) : "not listed"} |`);
  }
  L.push("", 'Judge by signups first, visits second, impressions last. Compare equal periods; under about 100 impressions say "too early"; wait eight weeks on a new site.');
  return L.join("\n");
}

// src/gtm/ab.ts
function abSize(base, target) {
  if (!(base > 0 && base < 1 && target > 0 && target < 1) || base === target) throw new Error("Give two different rates between 0 and 1, such as 0.02 0.03");
  return Math.ceil((1.96 + 0.8416) ** 2 * (base * (1 - base) + target * (1 - target)) / (base - target) ** 2);
}
function erf(x) {
  const sign = x < 0 ? -1 : 1;
  const a = Math.abs(x);
  const t = 1 / (1 + 0.3275911 * a);
  const y = 1 - ((((1.061405429 * t - 1.453152027) * t + 1.421413741) * t - 0.284496736) * t + 0.254829592) * t * Math.exp(-a * a);
  return sign * y;
}
function abRead(nA, convA, nB, convB) {
  if (Math.min(nA, nB) < 1 || convA < 0 || convA > nA || convB < 0 || convB > nB) throw new Error("Conversions must be between 0 and the number of people");
  const pa = convA / nA;
  const pb = convB / nB;
  const diff = pb - pa;
  const se = Math.sqrt(pa * (1 - pa) / nA + pb * (1 - pb) / nB);
  const low = diff - 1.96 * se;
  const high = diff + 1.96 * se;
  const pct2 = (x) => `${(100 * x).toFixed(2)}%`;
  const head = `A ${pct2(pa)} (${convA}/${nA})   B ${pct2(pb)} (${convB}/${nB})`;
  if (Math.min(convA, convB, nA - convA, nB - convB) < 5) {
    return { rateA: pa, rateB: pb, diff, low, high, p: NaN, verdict: "hint_only", ahead: null, text: head + "\nHINT ONLY: fewer than 5 results in one group. Collect more data." };
  }
  const p = (convA + convB) / (nA + nB);
  const z2 = diff / Math.sqrt(p * (1 - p) * (1 / nA + 1 / nB));
  const pv = 2 * (1 - 0.5 * (1 + erf(Math.abs(z2) / Math.SQRT2)));
  const sign = (x) => `${x >= 0 ? "+" : ""}${(100 * x).toFixed(2)}%`;
  let text = `${head}
Difference (B minus A): ${sign(diff)}, likely between ${sign(low)} and ${sign(high)}. p = ${pv.toFixed(3)}`;
  const proven = pv < 0.05;
  const ahead = proven ? pb > pa ? "B" : "A" : null;
  text += proven ? `
${ahead} IS AHEAD, and chance alone is an unlikely reason. Counts as proven only if the sample size was planned before the test.` : "\nNOT PROVEN: this gap could be chance. Treat it as a hint.";
  return { rateA: pa, rateB: pb, diff, low, high, p: pv, verdict: proven ? "proven" : "not_proven", ahead, text };
}

// src/gtm/article-check.ts
var FRONT_MATTER_KEYS = ["title", "description", "slug", "author", "published", "updated", "question", "sources_checked"];
var FILLER = ["game-changer", "game changer", "in today's", "delve", "unlock", "seamless", "leverage", "revolutioniz", "cutting-edge", "ever-evolving", "it's important to note", "in conclusion", "let that sink in", "here's the thing"];
function checkArticle(markdown, site = "") {
  const fix = [];
  const look = [];
  const m = markdown.replace(/^\uFEFF/, "").match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n([\s\S]*)$/);
  const fm = {};
  let body = markdown;
  if (!m) fix.push("Add front matter between --- lines (title, description, slug, author, published, updated, question, sources_checked).");
  else {
    for (const line of m[1].split(/\r?\n/)) {
      const i = line.indexOf(":");
      if (i > 0) fm[line.slice(0, i).trim()] = line.slice(i + 1).trim().replace(/^["']|["']$/g, "");
    }
    body = m[2];
    for (const k of FRONT_MATTER_KEYS) if (!fm[k]) fix.push(`Front matter is missing: ${k}`);
    if ((fm.title ?? "").length > 65) look.push(`Title is ${fm.title.length} characters and may be cut off`);
    const d2 = (fm.description ?? "").length;
    if (d2 < 70 || d2 > 165) look.push(`Description is ${d2} characters. Aim for 70 to 165`);
  }
  if ((body.match(/^# /gm) || []).length > 1) fix.push("More than one main heading");
  if ((body.match(/^## /gm) || []).length < 2) look.push("Fewer than two sections");
  const paras = body.split(/\n\s*\n/).map((p) => p.trim()).filter(Boolean);
  const prose = paras.filter((p) => !/^[#|!>\-*<\d]/.test(p));
  const wc = (s) => s.split(/\s+/).filter(Boolean).length;
  if (prose.length && wc(prose[0]) > 75) fix.push(`The first paragraph is ${wc(prose[0])} words. Answer in 40 to 60`);
  for (const p of prose) if (wc(p) > 110) look.push("Long paragraph: " + p.split(/\s+/).slice(0, 8).join(" ") + "...");
  const tableRows = body.split(/\r?\n/).filter((l) => /^\|.+\|$/.test(l.trim()));
  if (!tableRows.length) look.push("No table. Fine unless the reader is comparing things");
  if (tableRows.some((r) => /\|\s*\|/.test(r) && !/^\|[\s:-]+\|$/.test(r.replace(/\|[\s:-]*(?=\|)/g, "|")))) fix.push('A table has an empty cell: write "Not published" instead');
  const images = [...body.matchAll(/!\[(.*?)\]\((.*?)\)/g)];
  if (!images.length) look.push("No picture. Add one only if it shows something words can't");
  for (const [, alt, src] of images) if (alt.length < 15) fix.push(`Picture needs real alt text: ${src}`);
  const links = [...body.matchAll(/(?<!!)\[(.+?)\]\((\S+?)\)/g)].map((x) => ({ text: x[1], url: x[2] }));
  const inside = links.filter((l) => l.url.startsWith("/") || site && l.url.includes(site)).map((l) => l.url);
  const out = links.filter((l) => /^https?:/.test(l.url) && !inside.includes(l.url)).map((l) => l.url);
  if (new Set(out).size < 3) look.push(`Only ${new Set(out).size} outside sources`);
  if (new Set(inside).size < 2) look.push(`Only ${new Set(inside).size} links to our own pages`);
  for (const l of links) if (["here", "click here", "this", "link", "read more"].includes(l.text.toLowerCase())) fix.push(`Link words say nothing: [${l.text}](${l.url})`);
  if (/[?&](ref|via|aff|sid1|partner)=|\/go\//.test(body) && !/commission|affiliate|paid partner|sponsored/i.test(body.slice(0, 1800))) fix.push("Referral link without a disclosure near the top");
  for (const line of body.split(/\r?\n/)) {
    if (/(\d+%|\$\s?\d|\b\d{2,}\s+(percent|times|companies|users|people))/.test(line) && !line.includes("](") && !/^[#!]/.test(line)) look.push("Number without a link on the same line: " + line.trim().slice(0, 80));
  }
  const em = (body.match(/—/g) || []).length;
  if (em) fix.push(`${em} em dashes`);
  const lower = body.toLowerCase();
  for (const w of FILLER) if (lower.includes(w)) fix.push(`Filler wording: ${w}`);
  if (/\bwe (tested|used|interviewed|surveyed|measured)\b/i.test(body)) look.push("Says we tested, used or asked. Confirm it really happened");
  if (/TODO|TBD|\[(name|link|date|x)\]|lorem/i.test(body)) fix.push("Unfinished placeholder");
  return { fix, look, words: wc(body), sources: new Set(out).size, ownLinks: new Set(inside).size, pictures: images.length, table: tableRows.length > 0, ready: fix.length === 0, frontMatter: fm };
}
function renderArticleCheck(r) {
  const L = [...r.fix.map((x) => `FIX   ${x}`), ...r.look.map((x) => `LOOK  ${x}`)];
  L.push("", `${r.words} words, ${r.sources} sources, ${r.ownLinks} own links, ${r.pictures} pictures, ${r.table ? "a" : "no"} table. ${r.ready ? "Ready for a human reviewer" : "Not ready"}.`);
  return L.join("\n");
}

// src/gtm/log.ts
var LOG_TABS = {
  products: ["product", "constraint", "customers", "deal", "next_step"],
  content: ["date", "piece", "channel", "tracking_code", "link", "views", "clicks", "signups", "note"],
  tests: ["bet", "version_a", "version_b", "n_a", "conv_a", "n_b", "conv_b", "verdict", "lesson"],
  questions: ["question", "buyer", "stage", "source", "demand", "fit", "proof", "win", "page", "format"],
  articles: ["url", "question", "published", "updated", "impressions", "clicks", "position", "signups"],
  visibility: ["date", "engine", "answers", "named", "cited", "note"],
  links: ["target", "contact", "asked", "result", "link_type", "visitors"],
  events: ["event", "date", "place", "cost", "score", "role", "result"],
  lessons: ["kind", "text", "audience", "channel", "evidence"]
};
var LESSON_KINDS = ["hint", "rule", "retired"];
function isLogTab(t) {
  return t in LOG_TABS;
}
function addLog(db2, tab, data) {
  if (!isLogTab(tab)) throw new Error(`Unknown tab "${tab}". Tabs: ${Object.keys(LOG_TABS).join(", ")}`);
  if (!data || typeof data !== "object" || Array.isArray(data)) throw new Error("data must be an object");
  if (tab === "lessons") {
    const kind = String(data.kind ?? "hint").toLowerCase();
    if (!LESSON_KINDS.includes(kind)) throw new Error(`lesson kind must be one of ${LESSON_KINDS.join(", ")}`);
    if (!data.text) throw new Error("a lesson needs text");
    data = { ...data, kind };
  }
  const r = db2.prepare(`INSERT INTO gtm_log (tab, data) VALUES (?, ?)`).run(tab, JSON.stringify(data));
  return Number(r.lastInsertRowid);
}
function listLog(db2, tab, opts = {}) {
  const cond = [];
  const args = [];
  if (tab) {
    cond.push("tab = ?");
    args.push(tab);
  }
  if (opts.since) {
    cond.push("created_at >= ?");
    args.push(opts.since);
  }
  const rows = db2.prepare(`SELECT id, tab, data, created_at FROM gtm_log ${cond.length ? "WHERE " + cond.join(" AND ") : ""} ORDER BY id DESC LIMIT ?`).all(...args, opts.limit ?? 200);
  let out = rows.map((r) => ({ id: r.id, tab: r.tab, data: JSON.parse(r.data), created_at: r.created_at }));
  if (opts.where) out = out.filter((r) => Object.entries(opts.where).every(([k, v]) => String(r.data[k] ?? "").toLowerCase() === String(v).toLowerCase()));
  return out;
}
function lessons(db2, kind) {
  return listLog(db2, "lessons", { limit: 500, where: kind ? { kind } : void 0 });
}
function renderLogRows(rows) {
  if (!rows.length) return "(no rows)";
  const cols = Array.from(new Set(rows.flatMap((r) => Object.keys(r.data))));
  const L = [`| id | when | ${cols.join(" | ")} |`, `| --- | --- | ${cols.map(() => "---").join(" | ")} |`];
  for (const r of rows) L.push(`| ${r.id} | ${r.created_at.slice(0, 10)} | ${cols.map((c) => String(r.data[c] ?? "").replace(/\|/g, "/").replace(/\n/g, " ")).join(" | ")} |`);
  return L.join("\n");
}
var DESK_STATUSES = ["review", "approved", "changes", "dropped", "published"];
function slugify(s) {
  return s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 60) || "article";
}
function deskQueue(db2, article) {
  const title = String(article.title ?? "");
  if (!title) throw new Error("an article needs a title");
  let id = String(article.id ?? slugify(title));
  const exists = (x) => !!db2.prepare(`SELECT 1 FROM desk_articles WHERE id = ?`).get(x);
  if (!article.id) for (let n = 2; exists(id); n++) id = `${slugify(title)}-${n}`;
  else if (exists(id)) throw new Error(`article ${id} already exists; use deskUpdate`);
  const data = { ...article, id, status: "review" };
  db2.prepare(`INSERT INTO desk_articles (id, status, title, reader, note, url, data) VALUES (?, 'review', ?, ?, '', '', ?)`).run(id, title, String(article.reader ?? ""), JSON.stringify(data));
  return id;
}
function deskGet(db2, id) {
  const r = db2.prepare(`SELECT * FROM desk_articles WHERE id = ?`).get(id);
  return r ? { ...r, data: JSON.parse(r.data) } : null;
}
function deskList(db2, status) {
  const rows = status ? db2.prepare(`SELECT id, status, title, reader, note, url, updated_at FROM desk_articles WHERE status = ? ORDER BY updated_at DESC`).all(status) : db2.prepare(`SELECT id, status, title, reader, note, url, updated_at FROM desk_articles ORDER BY updated_at DESC`).all();
  return rows;
}
function deskSetStatus(db2, id, status, opts = {}) {
  if (!DESK_STATUSES.includes(status)) throw new Error(`status must be one of ${DESK_STATUSES.join(", ")}`);
  const cur = deskGet(db2, id);
  if (!cur) throw new Error(`no article ${id}`);
  if (status === "approved" && !opts.owner) throw new Error("Only the owner approves: run `getfound desk approve <id>` yourself.");
  if (status === "published" && cur.status !== "approved") throw new Error(`article ${id} is "${cur.status}", not approved. Nothing is published without the owner's approval.`);
  const data = { ...cur.data, status, note: opts.note ?? cur.note, url: opts.url ?? cur.url };
  db2.prepare(`UPDATE desk_articles SET status = ?, note = ?, url = ?, data = ?, updated_at = datetime('now') WHERE id = ?`).run(status, opts.note ?? cur.note, opts.url ?? cur.url, JSON.stringify(data), id);
}
function deskApprove(db2, id, note) {
  deskSetStatus(db2, id, "approved", { note, owner: true });
}
function renderDesk(rows) {
  if (!rows.length) return "The desk is empty.";
  const L = ["| id | status | title | reader | note | updated |", "| --- | --- | --- | --- | --- | --- |"];
  for (const r of rows) L.push(`| ${r.id} | ${r.status} | ${r.title} | ${r.reader} | ${(r.note || "").slice(0, 60)} | ${r.updated_at.slice(0, 16)} |`);
  const waiting = rows.filter((r) => r.status === "review").length;
  L.push("", waiting > 8 ? `${waiting} waiting for review: do not write more until the owner has read these.` : `${waiting} waiting for review.`);
  return L.join("\n");
}

// src/gtm/links.ts
var code = (s) => s.toLowerCase().replace(/[^a-z0-9]+/g, "").slice(0, 24);
function trackedLink(s) {
  const d2 = s.date ?? /* @__PURE__ */ new Date();
  const yyyy = d2.getFullYear();
  const mm = String(d2.getMonth() + 1).padStart(2, "0");
  const dd = String(d2.getDate()).padStart(2, "0");
  const utmCampaign = `${code(s.product)}-${yyyy}-${mm}`;
  const utmContent = `${code(s.angle)}-${code(s.format)}-${code(s.version)}-${mm}${dd}`;
  const u = new URL(s.pageUrl);
  u.searchParams.set("utm_source", code(s.source));
  u.searchParams.set("utm_medium", code(s.medium ?? defaultMedium(s.source)));
  u.searchParams.set("utm_campaign", utmCampaign);
  u.searchParams.set("utm_content", utmContent);
  const out = { pageLink: u.toString(), utmCampaign, utmContent };
  if (s.affiliateUrl) {
    const a = new URL(s.affiliateUrl);
    a.searchParams.set(s.affiliateParam ?? "sid1", utmContent);
    out.affiliateLink = a.toString();
  }
  return out;
}
function defaultMedium(source) {
  const s = source.toLowerCase();
  if (/linkedin|reddit|x|twitter|threads|instagram|tiktok|youtube|facebook/.test(s)) return "social";
  if (/email|newsletter/.test(s)) return "email";
  if (/event|webinar/.test(s)) return "event";
  if (/chatgpt|perplexity|gemini|claude|copilot/.test(s)) return "ai";
  return "referral";
}

// src/gtm/cli.ts
var kv = (pairs) => Object.fromEntries((pairs ?? []).map((p) => {
  const i = p.indexOf("=");
  if (i < 1) throw new Error(`--set expects key=value, got "${p}"`);
  const v = p.slice(i + 1);
  return [p.slice(0, i), /^-?\d+(\.\d+)?$/.test(v) ? Number(v) : v];
}));
var parseData = (o) => ({ ...o.json ? JSON.parse(o.json) : {}, ...kv(o.set) });
var db = () => {
  if (!configExists()) throw new Error("No getfound.config.yaml here. Run `getfound init` first (the log and desk live in .getfound/getfound.db).");
  return openDb();
};
function registerGtmCommands(program2) {
  program2.command("audit <url>").description("Site audit for search and AI answers: robots, sitemap, status and canonical of every page, a sample read in depth, problems ranked reachable \u2192 one address \u2192 indexed \u2192 readable \u2192 distinct \u2192 useful.").option("--max <n>", "pages to read in depth", "60").option("--all <n>", "sitemap addresses to status-check", "1000").option("--render", "read the sample through Chrome so JavaScript-only pages show their text").option("--json", "print the full report as JSON").option("--out <file>", "also save the Markdown report (default .getfound/reports/audit-<host>-<date>.md when a config exists)").action(async (url, o) => {
    let deep;
    let close;
    if (o.render) {
      if (!configExists()) throw new Error("--render needs a getfound.config.yaml (for the Chrome settings). Run without --render or `getfound init` first.");
      const { renderedFetcher: renderedFetcher2 } = await Promise.resolve().then(() => (init_render(), render_exports));
      const r = await renderedFetcher2(loadConfig());
      deep = r.fetch;
      close = r.close;
    }
    try {
      const report = await siteAudit(url, { max: Number(o.max), maxAll: Number(o.all), deepFetcher: deep, onProgress: (m) => process.stderr.write(pc2.dim(`  ${m}
`)) });
      const md = renderAudit(report);
      console.log(o.json ? JSON.stringify(report, null, 2) : md);
      let out = o.out;
      if (!out && configExists()) {
        const dir = path6.join(dataDir(), "reports");
        fs5.mkdirSync(dir, { recursive: true });
        out = path6.join(dir, `audit-${new URL(report.site).host}-${report.checked}.md`);
      }
      if (out) {
        fs5.writeFileSync(out, md + "\n\n```json\n" + JSON.stringify(report, null, 2) + "\n```\n");
        console.error(pc2.dim(`saved ${out}`));
      }
    } finally {
      await close?.();
    }
  });
  program2.command("page-check <urls...>").description("Three gates for a page you want AI to cite: can it be fetched (robots, status, noindex, canonical), would it be chosen (title, description, sources, date), can the answer be lifted (headings, first sentences, tables, specifics).").option("--json").action(async (urls, o) => {
    const results = [];
    for (const u of urls) results.push(await pageCheck(u));
    if (o.json) console.log(JSON.stringify(results, null, 2));
    else console.log(results.map(renderPageCheck).join("\n\n"));
    if (!results.every((r) => r.ok)) process.exitCode = 1;
  });
  const questions = program2.command("questions").description("Question map: rank buyer questions by fit (\xD72), proof, win and demand.");
  questions.command("rank <csv>").description("Rank a CSV with columns question, fit, proof, win, demand (0\u20135; demand may be blank = unknown). Fit < 3 or proof < 2 = skip.").option("--json").option("--log", "add the ranked rows to the growth log (questions tab)").action((file, o) => {
    const ranked = rankQuestions(parseQuestionsCsv(fs5.readFileSync(file, "utf8")));
    console.log(o.json ? JSON.stringify(ranked, null, 2) : renderRanking(ranked));
    if (o.log) {
      const d2 = db();
      for (const r of ranked) addLog(d2, "questions", { question: r.question, buyer: r.buyer, stage: r.stage, source: r.source, demand: r.demand, fit: r.fit, proof: r.proof, win: r.win, page: r.page, format: r.format, score: r.score, verdict: r.verdict });
      console.error(pc2.dim(`logged ${ranked.length} questions`));
    }
  });
  program2.command("performance <pagesCsv>").description("Sort a Search Console export (Pages or Queries CSV) into: falling \u2192 refresh, close (position 4\u201315) \u2192 improve, seen-not-clicked \u2192 title, weak \u2192 proof and links, working, too early.").option("--before <csv>", "the same export for the previous period").option("--min <n>", "impressions below which a row is 'too early'", "100").option("--json").action((file, o) => {
    const r = searchPerformance(fs5.readFileSync(file, "utf8"), o.before ? fs5.readFileSync(o.before, "utf8") : void 0, Number(o.min));
    console.log(o.json ? JSON.stringify(r, null, 2) : renderPerformance(r));
  });
  const ab = program2.command("ab").description("Plan and read an A/B test honestly.");
  ab.command("size <base> <target>").description("People needed per version to see base \u2192 target (rates as 0.02 0.03) at 95% confidence, 80% power.").action((b, t) => console.log(`${abSize(Number(b), Number(t)).toLocaleString()} people per version`));
  ab.command("read <nA> <convA> <nB> <convB>").description("Verdict for visitors and conversions of A then B: proven / not proven / hint only.").option("--log <bet>", "record the result in the growth log (tests tab) with this bet text").action((na, ca, nb, cb, o) => {
    const r = abRead(Number(na), Number(ca), Number(nb), Number(cb));
    console.log(r.text);
    if (o.log) {
      addLog(db(), "tests", { bet: o.log, n_a: Number(na), conv_a: Number(ca), n_b: Number(nb), conv_b: Number(cb), verdict: r.verdict, ahead: r.ahead, p: Number.isNaN(r.p) ? null : Number(r.p.toFixed(4)) });
      console.error(pc2.dim("logged to tests"));
    }
  });
  const article = program2.command("article").description("Articles that answer one buyer question.");
  article.command("check <file>").description("Mechanical checks on a Markdown article: front matter, 40\u201360 word answer first, tables without empty cells, alt text, sources, link words, disclosure, filler, em dashes, placeholders.").option("--site <domain>", "your domain, to tell own links from sources").option("--json").action((file, o) => {
    const r = checkArticle(fs5.readFileSync(file, "utf8"), o.site ?? (configExists() ? loadConfig().brand.domains[0] : ""));
    console.log(o.json ? JSON.stringify(r, null, 2) : renderArticleCheck(r));
    if (!r.ready) process.exitCode = 1;
  });
  const log = program2.command("log").description(`Growth log in .getfound/getfound.db. Tabs: ${Object.keys(LOG_TABS).join(", ")}. Add rows, never overwrite; real counts only, blank for unknown.`);
  log.command("add <tab>").description("Add a row. Give fields with --set key=value (repeatable) and/or --json '{...}'.").option("--set <kv...>", "key=value pairs").option("--json <obj>", "JSON object").action((tab, o) => {
    if (!isLogTab(tab)) throw new Error(`Unknown tab "${tab}". Tabs: ${Object.keys(LOG_TABS).join(", ")}`);
    const id = addLog(db(), tab, parseData(o));
    console.log(pc2.green(`\u2714 ${tab} row ${id}`));
  });
  log.command("list [tab]").description("Show rows (newest first).").option("--since <date>", "YYYY-MM-DD").option("--limit <n>", "", "50").option("--where <kv...>", "key=value filters on the row data").option("--json").action((tab, o) => {
    if (tab && !isLogTab(tab)) throw new Error(`Unknown tab "${tab}". Tabs: ${Object.keys(LOG_TABS).join(", ")}`);
    const rows = listLog(db(), tab, { since: o.since, limit: Number(o.limit), where: o.where ? kv(o.where) : void 0 });
    console.log(o.json ? JSON.stringify(rows, null, 2) : renderLogRows(rows));
  });
  log.command("tabs").description("Columns each tab expects.").action(() => {
    for (const [t, cols] of Object.entries(LOG_TABS)) console.log(`${pc2.bold(t.padEnd(11))} ${cols.join(", ")}`);
  });
  program2.command("lessons").description("Reusable lessons from the growth log: rules are followed, hints are tried again, retired ones are kept for the record.").option("--kind <kind>", "hint | rule | retired").option("--json").action((o) => {
    const rows = lessons(db(), o.kind);
    console.log(o.json ? JSON.stringify(rows, null, 2) : renderLogRows(rows));
  });
  const desk = program2.command("desk").description("Editorial desk: articles waiting for you. Writers queue; only you approve.");
  desk.command("list").option("--status <s>", "review | approved | changes | dropped | published").option("--json").action((o) => {
    const rows = deskList(db(), o.status);
    console.log(o.json ? JSON.stringify(rows, null, 2) : renderDesk(rows));
  });
  desk.command("show <id>").description("Print the article (JSON) or its body with --body.").option("--body", "print body_md only").action((id, o) => {
    const a = deskGet(db(), id);
    if (!a) throw new Error(`no article ${id}`);
    console.log(o.body ? String(a.data.body_md ?? a.data.body ?? "") : JSON.stringify(a, null, 2));
  });
  desk.command("queue <file>").description("Queue an article JSON file (article-format) for review.").action((file) => {
    const id = deskQueue(db(), JSON.parse(fs5.readFileSync(file, "utf8")));
    console.log(pc2.green(`\u2714 queued ${id} (status review)`));
  });
  desk.command("approve <id>").description("Owner only: approve an article. Agents cannot do this through MCP.").option("--note <text>").action((id, o) => {
    deskApprove(db(), id, o.note);
    console.log(pc2.green(`\u2714 ${id} approved`));
  });
  desk.command("status <id> <status>").description("Set review | changes | dropped | published (published needs a prior approval; pass --url).").option("--note <text>", "for 'changes': what to fix").option("--url <url>", "live address when published").action((id, status, o) => {
    deskSetStatus(db(), id, status, { note: o.note, url: o.url });
    console.log(pc2.green(`\u2714 ${id} \u2192 ${status}`));
  });
  program2.command("link <pageUrl>").description("Tracked link for one published version: utm_campaign=<product>-<yyyy>-<mm>, utm_content=<angle>-<format>-<version>-<mmdd>, plus the partner link with the same code as sub-id.").requiredOption("--angle <code>", "three-letter angle code").requiredOption("--format <f>", "post | carousel | reel | video | blog | email | reddit | event").requiredOption("--variant <v>", "a | b | ... (the version of the piece)").requiredOption("--source <s>", "linkedin | email | youtube | reddit | event | ...").option("--product <name>", "defaults to the brand name in config").option("--medium <m>", "defaults by source: social | email | event | referral").option("--affiliate <url>", "partner/referral link (defaults to gtm.tracking.affiliateUrl)").option("--affiliate-param <p>", "sub-id parameter (defaults to gtm.tracking.affiliateParam)").option("--log <piece>", "record this version in the growth log (content tab) with a short name").option("--json").action((pageUrl, o) => {
    const cfg = configExists() ? loadConfig() : void 0;
    const product = o.product ?? cfg?.brand.name;
    if (!product) throw new Error("--product is needed when there is no getfound.config.yaml");
    const r = trackedLink({ pageUrl, product, angle: o.angle, format: o.format, version: o.variant, source: o.source, medium: o.medium, affiliateUrl: o.affiliate ?? (cfg?.gtm.tracking.affiliateUrl || void 0), affiliateParam: o.affiliateParam ?? cfg?.gtm.tracking.affiliateParam });
    if (o.json) console.log(JSON.stringify(r, null, 2));
    else {
      console.log(pc2.bold("Page link:   ") + r.pageLink);
      if (r.affiliateLink) console.log(pc2.bold("Partner link:") + " " + r.affiliateLink);
      console.log(pc2.dim(`code ${r.utmContent} \xB7 campaign ${r.utmCampaign}`));
    }
    if (o.log) {
      addLog(db(), "content", { date: (/* @__PURE__ */ new Date()).toISOString().slice(0, 10), piece: o.log, channel: o.source, tracking_code: r.utmContent, link: r.pageLink });
      console.error(pc2.dim("logged to content"));
    }
  });
}

// src/cli.ts
process.removeAllListeners("warning");
process.on("warning", (w) => {
  if (w.name !== "ExperimentalWarning") console.warn(w);
});
var program = new Command();
program.name("getfound").description("Open-source GTM engine for AI startups: measure how AI answer engines mention, rank and cite your brand (AEO), audit the site, rank buyer questions, check articles, track links and tests, run the editorial desk \u2014 and keep the growth log.").version("0.2.0");
var fail = (msg) => {
  console.error(pc3.red("\u2716 ") + msg);
  process.exit(1);
};
function periodFilter(o) {
  return { from: sinceToDate(o.since, 30), to: o.to, topicId: o.topic, tag: o.tag, engine: o.engine, personaId: o.persona, region: o.region, promptType: o.type, intent: o.intent };
}
program.command("init").description(`Create ${CONFIG_FILE}: brand, competitors, topics, personas (Claude proposes them from your site).`).option("--from-url <url>", "your website; Claude reads it and proposes the whole config").option("--brand <name>", "brand name (used with --from-url or for a minimal config)").option("--category <text>", "market category (minimal config)").option("--competitors <list>", "comma-separated competitor names to force-include").option("--force", "overwrite an existing config").option("-y, --yes", "do not prompt").action(async (o) => {
  if (configExists() && !o.force) fail(`${CONFIG_FILE} already exists. Use --force to overwrite.`);
  let cfg;
  if (o.fromUrl) {
    const llm = llmAvailable();
    if (!llm.ok) fail("Claude is needed to propose a config: install Claude Code (`npm i -g @anthropic-ai/claude-code`) or set ANTHROPIC_API_KEY. Or run `getfound init --brand X --category Y` for a minimal config.");
    console.log(pc3.dim(`Reading ${o.fromUrl} and asking Claude (${llm.via}) to propose category, topics, competitors and personas\u2026`));
    cfg = await proposeConfig(o.fromUrl, "claude-sonnet-5-6", { brandName: o.brand, competitors: o.competitors?.split(",").map((s) => s.trim()) });
  } else if (o.brand && o.category) {
    cfg = minimalConfig(o.brand, o.fromUrl ? new URL(o.fromUrl).hostname : "", o.category);
  } else {
    const rl = createInterface({ input: process.stdin, output: process.stdout });
    const url = (await rl.question("Your website URL (blank for manual setup): ")).trim();
    if (url) {
      rl.close();
      console.log(pc3.dim("Reading the site and asking Claude to propose a config\u2026"));
      cfg = await proposeConfig(/^https?:/.test(url) ? url : `https://${url}`, "claude-sonnet-5-6");
    } else {
      const brand = (await rl.question("Brand name: ")).trim();
      const domain = (await rl.question("Primary domain (e.g. acme.com): ")).trim();
      const category = (await rl.question("Market category (e.g. 'project management software for agencies'): ")).trim();
      rl.close();
      cfg = minimalConfig(brand, domain, category);
    }
  }
  const p = saveConfig(cfg);
  const db2 = openDb();
  db2.prepare(`INSERT INTO config_versions (yaml, note) VALUES (?, 'init')`).run(YAML2.stringify(cfg));
  console.log(pc3.green("\u2714 ") + `wrote ${p}`);
  console.log(`  category:    ${cfg.category}`);
  console.log(`  brand:       ${cfg.brand.name} (${cfg.brand.domains.join(", ")})`);
  console.log(`  competitors: ${cfg.competitors.map((c) => c.name).join(", ") || "(none \u2014 add some!)"}`);
  console.log(`  topics:      ${cfg.topics.map((t) => t.name).join(" \xB7 ")}`);
  console.log(`  personas:    ${cfg.personas.map((t) => t.name).join(" \xB7 ") || "(none)"}`);
  console.log(pc3.dim("\nReview the YAML (competitor list is a decision \u2014 wrong brands distort your share). Then: getfound prompts generate"));
});
var prompts = program.command("prompts").description("Build and manage the prompt library (six types, intent tags).");
prompts.command("generate").description("Generate prompts per topic with Claude (\u22484 discovery, 1 competitor, 1 validation, 1 accuracy, 1 sentiment, 2 market perception per 10).").option("--per-topic <n>", "prompts per topic", "10").option("--topic <id>", "only this topic").option("--types <list>", "comma-separated subset of: " + PROMPT_TYPES.join(",")).option("--dry-run", "print, do not save").action(async (o) => {
  const cfg = loadConfig();
  const db2 = openDb();
  const drafts = await generatePrompts(cfg, { perTopic: Number(o.perTopic), topicIds: o.topic ? [o.topic] : void 0, types: o.types?.split(",") });
  let errors = 0;
  const good = drafts.filter((d2) => {
    const issues = validatePrompt(d2, cfg);
    const errs = issues.filter((i) => i.level === "error");
    const tag = errs.length ? pc3.red("\u2716") : issues.length ? pc3.yellow("!") : pc3.green("\u2714");
    console.log(`${tag} ${pc3.dim(d2.topicId.padEnd(16))} ${pc3.cyan(d2.type.padEnd(17))} ${d2.text}`);
    for (const i of issues) console.log(`     ${i.level === "error" ? pc3.red(i.message) : pc3.yellow(i.message)}`);
    if (errs.length) errors++;
    return !errs.length;
  });
  if (o.dryRun) return;
  const r = upsertPrompts(db2, good);
  console.log(pc3.green(`
\u2714 saved ${r.added} new prompts (${r.existing} already existed${errors ? `, ${errors} rejected` : ""}). Total active: ${listPrompts(db2).length}`));
  console.log(pc3.dim("Next: getfound login   (one-time sign-in to the engines)  \u2192  getfound run"));
});
prompts.command("list").option("--topic <id>").option("--type <type>").option("--tag <tag>").option("--json", "JSON output").action((o) => {
  const rows = listPrompts(openDb(), { topicId: o.topic, type: o.type, tag: o.tag });
  if (o.json) return console.log(JSON.stringify(rows, null, 2));
  for (const r of rows) console.log(`${pc3.dim(r.id)}  ${r.topic_id.padEnd(16)} ${pc3.cyan(r.type.padEnd(17))} ${r.intent.padEnd(13)} ${r.text}`);
  console.log(pc3.dim(`${rows.length} prompts`));
});
prompts.command("add <text>").requiredOption("--topic <id>").requiredOption("--type <type>", PROMPT_TYPES.join("|")).option("--tags <list>", "comma-separated extra tags").action((text, o) => {
  const cfg = loadConfig();
  const type = o.type;
  const d2 = { text, topicId: o.topic, type, intent: defaultIntent(type), tags: [`intent:${defaultIntent(type)}`, `type:${type}`, ...o.tags?.split(",") ?? []] };
  const issues = validatePrompt(d2, cfg);
  for (const i of issues) console.log(i.level === "error" ? pc3.red("\u2716 " + i.message) : pc3.yellow("! " + i.message));
  if (issues.some((i) => i.level === "error")) fail("prompt rejected");
  upsertPrompts(openDb(), [d2]);
  console.log(pc3.green("\u2714 added"));
});
prompts.command("import <csv>").description("Import CSV with columns topic,prompt,type,tags (tags separated by ;)").action((file) => {
  const cfg = loadConfig();
  const drafts = parsePromptsCsv(fs6.readFileSync(file, "utf8"));
  const good = drafts.filter((d2) => {
    const errs = validatePrompt(d2, cfg).filter((i) => i.level === "error");
    if (errs.length) console.log(pc3.red(`\u2716 ${d2.text} \u2014 ${errs.map((e) => e.message).join("; ")}`));
    return !errs.length;
  });
  const r = upsertPrompts(openDb(), good);
  console.log(pc3.green(`\u2714 imported ${r.added} new (${r.existing} existing, ${drafts.length - good.length} rejected)`));
});
prompts.command("validate").description("Re-validate every prompt against the current config").action(() => {
  const cfg = loadConfig();
  let bad = 0;
  for (const r of listPrompts(openDb())) {
    const issues = validatePrompt({ text: r.text, type: r.type, intent: r.intent, topicId: r.topic_id }, cfg);
    if (!issues.length) continue;
    if (issues.some((i) => i.level === "error")) bad++;
    console.log(`${pc3.dim(r.id)} ${r.text}`);
    for (const i of issues) console.log(`   ${i.level === "error" ? pc3.red(i.message) : pc3.yellow(i.message)}`);
  }
  console.log(bad ? pc3.red(`${bad} prompts with errors`) : pc3.green("\u2714 no errors"));
});
prompts.command("pause <id>").action((id) => (setPromptActive(openDb(), id, false), console.log("paused")));
prompts.command("resume <id>").action((id) => (setPromptActive(openDb(), id, true), console.log("resumed")));
program.command("login").description("Open the dedicated GetFound Chrome profile on each engine so you can sign in once.").option("--engines <list>", "comma-separated subset").option("--check", "do not open tabs for sign-in; report which engines are already signed in").action(async (o) => {
  const cfg = loadConfig();
  const engines = (o.engines?.split(",") ?? cfg.engines).filter((e) => ENGINE_IDS.includes(e));
  if (o.check) {
    const chrome2 = await openChrome(cfg, { headless: false });
    const sels = loadSelectors();
    try {
      for (const e of engines) {
        const page = await chrome2.context.newPage();
        let state = "signed in";
        try {
          await page.goto(ENGINES[e].url.replace(/\?.*$/, ""), { waitUntil: "domcontentloaded", timeout: 3e4 });
          await page.waitForLoadState("networkidle", { timeout: 8e3 }).catch(() => {
          });
          await page.waitForTimeout(1500);
          const urlWall = /\/auth\/login|accounts\.google\.com|\/login\b|\/signup\b/.test(page.url());
          const selWall = (await Promise.all((sels[e]?.loginWall ?? []).map((s) => page.locator(s).count()))).some((n) => n > 0);
          const textWall = await page.evaluate(
            () => [...globalThis.document.querySelectorAll("a,button")].some((el) => {
              const r = el.getBoundingClientRect();
              return r.width > 0 && r.height > 0 && /^(log ?in|sign ?in|sign ?up)$/i.test((el.textContent || "").trim());
            })
          );
          if (urlWall || selWall || textWall) state = "NOT signed in";
        } catch (err) {
          state = `unreachable (${err.message.split("\n")[0]})`;
        }
        console.log(`${state.startsWith("signed") ? pc3.green("\u2714") : pc3.yellow("!")} ${e.padEnd(11)} ${state}`);
        await page.close();
      }
    } finally {
      await chrome2.close();
    }
    console.log(pc3.dim("Engines marked NOT signed in: run `getfound login` and sign in, then re-check."));
    return;
  }
  const chrome = await openChrome(cfg, { headless: false });
  for (const e of engines) {
    const page = await chrome.context.newPage();
    await page.goto(ENGINES[e].url.replace(/\?.*$/, ""), { waitUntil: "domcontentloaded" }).catch(() => {
    });
  }
  console.log(pc3.green("\u2714 Chrome is open with one tab per engine."));
  console.log("  Sign in to each (ChatGPT, Perplexity, Gemini, Claude; Google for AI Mode). Close the window when done \u2014 sessions persist in the GetFound profile.");
  console.log(pc3.dim("  Profile: " + (cfg.browser.profileDir ?? "~/.getfound/chrome-profile")));
  await chrome.browser.close().catch(() => {
  });
});
program.command("doctor").description("Check Chrome, Claude access, API keys, config and database.").action(() => {
  const ok = (s) => console.log(pc3.green("\u2714 ") + s), warn = (s) => console.log(pc3.yellow("! ") + s);
  try {
    ok(`Chrome: ${findChrome()}`);
  } catch (e) {
    warn(e.message);
  }
  const llm = llmAvailable();
  llm.ok ? ok(`Claude available via ${llm.via === "api" ? "ANTHROPIC_API_KEY" : "claude CLI"}`) : warn("Claude not available \u2014 set ANTHROPIC_API_KEY or install Claude Code (needed for prompt generation, brand discovery, sentiment, recommendations)");
  for (const e of ENGINE_IDS) console.log(`  ${apiAvailable(e) ? pc3.green("api ") : pc3.dim("ui  ")} ${e}`);
  if (configExists()) {
    try {
      const cfg = loadConfig();
      ok(`config: ${cfg.brand.name} \xB7 ${cfg.topics.length} topics \xB7 ${cfg.competitors.length} competitors \xB7 engines ${cfg.engines.join(",")}`);
      const db2 = openDb();
      const n = db2.prepare(`SELECT COUNT(*) n FROM executions`).get().n;
      ok(`db: ${listPrompts(db2).length} active prompts \xB7 ${n} executions \xB7 ${path7.join(dataDir(), "getfound.db")}`);
    } catch (e) {
      warn(e.message);
    }
  } else warn(`no ${CONFIG_FILE} here \u2014 run getfound init`);
});
program.command("run").description("Execute today's cycle: every active prompt \xD7 engine \xD7 region \xD7 persona. Idempotent per ET day; resumable.").option("--engines <list>", "comma-separated subset of " + ENGINE_IDS.join(",")).option("--driver <d>", "cdp (your Chrome, default) | api (keys required)", "cdp").option("--tag <tag>", "only prompts with this tag").option("--topic <id>", "only this topic").option("--limit <n>", "only the first n prompts (smoke test)").option("--force", "re-run even if today's execution exists").option("--no-llm", "skip Claude analysis (string matching only)").option("--plan", "show the execution matrix and exit").action(async (o) => {
  const cfg = loadConfig();
  const db2 = openDb();
  const engines = o.engines ? o.engines.split(",") : void 0;
  if (engines) {
    for (const e of engines) if (!ENGINE_IDS.includes(e)) fail(`unknown engine ${e}`);
  }
  const opts = { engines, driver: o.driver, tag: o.tag, topicId: o.topic, limit: o.limit ? Number(o.limit) : void 0, force: !!o.force, llm: o.llm !== false };
  if (o.plan) {
    const { jobs, skipped } = planJobs(db2, cfg, opts);
    console.log(`${jobs.length} executions to run today (${skipped} already done). By engine: ${JSON.stringify(Object.fromEntries(Object.entries(jobs.reduce((a, j) => (a[j.engine] = (a[j.engine] ?? 0) + 1, a), {}))))}`);
    return;
  }
  let done = 0, total = 0;
  const t0 = Date.now();
  await runAll(db2, cfg, {
    ...opts,
    onEvent: (e) => {
      if (e.type === "plan") {
        total = e.total;
        console.log(pc3.bold(`Running ${e.total} executions`) + pc3.dim(` (${e.skipped} already done today) \u2014 ${Object.entries(e.byEngine).map(([k, v]) => `${k}:${v}`).join(" ")}`));
        if (e.total && o.driver !== "api") console.log(pc3.dim("Using your Chrome (GetFound profile). Leave the window alone while it runs; ~20\u201340s per execution."));
      } else if (e.type === "done") {
        done++;
        const r = e.result;
        const mark = r.status === "ok" ? pc3.green("\u2714") : r.status === "empty" ? pc3.yellow("\u2205") : pc3.red("\u2716");
        console.log(`${mark} ${String(done).padStart(3)}/${total} ${e.job.engine.padEnd(10)} ${pc3.dim(e.job.promptId)} ${e.job.promptText.slice(0, 60).padEnd(60)} ${pc3.dim(`${(e.ms / 1e3).toFixed(0)}s \xB7 ${r.citations.length} cites`)}${r.error ? pc3.red(" " + r.error) : ""}`);
      } else if (e.type === "engine-blocked") {
        console.log(pc3.red(`\u2716 ${e.engine}: stopping this engine \u2014 ${e.reason}`));
      } else if (e.type === "finish") {
        console.log(pc3.bold(`
Done: ${e.ok} ok, ${e.failed} failed in ${((Date.now() - t0) / 6e4).toFixed(1)} min.`) + pc3.dim("  \u2192 getfound dashboard"));
      }
    }
  });
});
program.command("ingest").description("Store an answer captured by other means (e.g. Claude in Chrome). Reads answer text from --file or stdin.").requiredOption("--prompt <id>").requiredOption("--engine <engine>").option("--file <path>", "text file with the answer").option("--citations <list>", "comma-separated URLs").option("--fanouts <list>", "comma-separated search queries shown by the engine").option("--persona <id>", "", "").option("--region <r>").option("--date <YYYY-MM-DD>").option("--no-llm").action(async (o) => {
  const cfg = loadConfig();
  const text = o.file ? fs6.readFileSync(o.file, "utf8") : fs6.readFileSync(0, "utf8");
  const id = await ingestAnswer(openDb(), cfg, { promptId: o.prompt, engine: o.engine, answerText: text, citations: o.citations?.split(",").map((s) => s.trim()).filter(Boolean), fanouts: o.fanouts?.split(",").map((s) => s.trim()).filter(Boolean), personaId: o.persona, region: o.region, date: o.date, driver: "claude-in-chrome", llm: o.llm !== false });
  console.log(pc3.green(`\u2714 stored execution ${id}`));
});
program.command("reanalyze").description("Recompute mentions/citations/claims for stored answers (after changing brands, aliases, competitors or citation rules).").option("--since <d>", "e.g. 30d").option("--no-llm").action(async (o) => {
  const cfg = loadConfig();
  const n = await reanalyzeAll(openDb(), cfg, { since: o.since ? sinceToDate(o.since) : void 0, llm: o.llm !== false, onProgress: (i, n2) => process.stdout.write(`\r${i}/${n2}`) });
  console.log(pc3.green(`
\u2714 reanalyzed ${n} executions`));
});
var filterOpts = (c) => c.option("--since <d>", "7d | 4w | YYYY-MM-DD (default 30d)").option("--to <YYYY-MM-DD>").option("--topic <id>").option("--tag <tag>").option("--engine <engine>").option("--persona <id>", "'' for baseline only").option("--region <r>").option("--type <promptType>").option("--intent <commercial|informational>");
filterOpts(program.command("dashboard").description("Terminal dashboard: visibility, rank, share of voice, position, citations, competitors, sentiment.")).option("--json", "machine-readable summary").option("--md [file]", "write a Markdown report (default .getfound/reports/<date>.md)").action((o) => {
  const cfg = loadConfig();
  const s = buildSummary(openDb(), cfg, periodFilter(o));
  if (o.json) return console.log(JSON.stringify(s, null, 2));
  if (o.md) {
    const file = typeof o.md === "string" ? o.md : path7.join(dataDir(), "reports", `${todayET()}.md`);
    fs6.mkdirSync(path7.dirname(file), { recursive: true });
    fs6.writeFileSync(file, renderMarkdown(s));
    console.log(pc3.green("\u2714 ") + file);
    return;
  }
  console.log(renderDashboard(s));
});
filterOpts(program.command("competitors").description("Head-to-head by topic: who AI names where you are absent.")).option("--json").action((o) => {
  const cfg = loadConfig();
  const db2 = openDb();
  const f = periodFilter(o);
  const s = buildSummary(db2, cfg, f);
  if (o.json) return console.log(JSON.stringify({ overall: s.competitors, topics: s.topics }, null, 2));
  console.log(pc3.bold("Overall"));
  s.competitors.forEach((c, i) => console.log(`  #${i + 1} ${(c.brand === cfg.brand.name ? pc3.cyan(c.brand) : c.brand).padEnd(30)} vis ${pct(c.visibility).padStart(5)}  sov ${pct(c.shareOfVoice).padStart(5)}  pos ${c.avgPosition?.toFixed(1) ?? "\u2014"}`));
  for (const t of cfg.topics) {
    const runs = loadRuns(db2, { ...f, topicId: t.id });
    if (!runs.length) continue;
    const sub = buildSummary(db2, cfg, { ...f, topicId: t.id });
    console.log(pc3.bold(`
${t.name}`) + pc3.dim(`  (${runs.length} runs)`));
    sub.competitors.slice(0, 6).forEach((c, i) => console.log(`  #${i + 1} ${(c.brand === cfg.brand.name ? pc3.cyan(c.brand) : c.brand).padEnd(30)} ${pct(c.visibility).padStart(5)}`));
    const lost = runs.filter((r) => r.brands.length && !r.brands.some((b) => b.toLowerCase() === cfg.brand.name.toLowerCase()));
    if (lost.length) console.log(pc3.dim(`  absent in ${lost.length}/${runs.length} answers that named a brand; they named: ${[...new Set(lost.flatMap((r) => r.brands))].slice(0, 6).join(", ")}`));
  }
});
filterOpts(program.command("citations").description("Where AI's citations come from: categories, domains, your share, competitor pages to study.")).option("--category <c>", "only this category (owned|competition|social|earned_media|earned_institutions|pr_wire|other|custom)").option("--json").action((o) => {
  const cfg = loadConfig();
  const runs = loadRuns(openDb(), periodFilter(o));
  const cits = runs.flatMap((r) => r.citations.map((c) => ({ ...c, engine: r.engine, promptId: r.promptId }))).filter((c) => !o.category || c.category === o.category);
  if (o.json) return console.log(JSON.stringify(cits, null, 2));
  const byUrl = /* @__PURE__ */ new Map();
  for (const c of cits) {
    const e = byUrl.get(c.url) ?? { n: 0, category: c.category, engines: /* @__PURE__ */ new Set() };
    e.n++;
    e.engines.add(c.engine);
    byUrl.set(c.url, e);
  }
  console.log(pc3.bold(`${cits.length} citations across ${runs.length} runs`));
  for (const [url, v] of [...byUrl.entries()].sort((a, b) => b[1].n - a[1].n).slice(0, 40)) console.log(`${String(v.n).padStart(4)}  ${v.category.padEnd(19)} ${[...v.engines].join(",").padEnd(22)} ${url}`);
});
filterOpts(program.command("prompts-report").description("Per-prompt visibility (lowest first) \u2014 where you lose.")).option("--json").action((o) => {
  const cfg = loadConfig();
  const rows = promptBreakdown(openDb(), cfg, periodFilter(o));
  if (o.json) return console.log(JSON.stringify(rows, null, 2));
  for (const r of rows) console.log(`${pct(r.visibility).padStart(5)}  ${pc3.dim(r.promptId)} ${pc3.cyan(r.type.padEnd(17))} ${r.text.slice(0, 70).padEnd(70)} ${pc3.dim(r.brandsSeen.join(", "))}`);
});
program.command("diagnose").description("Six-question visibility-drop diagnosis (platforms \u2192 topics \u2192 prompts \u2192 citations \u2192 scope \u2192 action).").option("--window <days>", "compare last N days with the N before", "7").option("--json").action((o) => {
  const cfg = loadConfig();
  const d2 = diagnose(openDb(), cfg, { windowDays: Number(o.window) });
  console.log(o.json ? JSON.stringify(d2, null, 2) : d2.text);
});
program.command("recommend").description("Weekly action brief (Claude): top opportunities, one of four actions each, owner, pages to study, measurable check.").option("--since <d>", "data window (default 14d)").option("--no-write", "print only").action(async (o) => {
  const cfg = loadConfig();
  console.log(pc3.dim("Asking Claude for this week's brief\u2026"));
  const r = await recommend(openDb(), cfg, { since: o.since ? sinceToDate(o.since) : void 0, write: o.write !== false });
  console.log(r.markdown);
  if (r.path) console.log(pc3.green("\u2714 ") + r.path);
});
filterOpts(program.command("export").description("Export raw executions (with mentions and citations) or the summary.")).option("--format <f>", "json | csv | md", "json").option("--out <file>").action((o) => {
  const cfg = loadConfig();
  const db2 = openDb();
  const f = periodFilter(o);
  let body;
  if (o.format === "md") body = renderMarkdown(buildSummary(db2, cfg, f));
  else {
    const runs = loadRuns(db2, f);
    const answers = new Map(db2.prepare(`SELECT id, answer_text, fanouts, screenshot_path, driver FROM executions`).all().map((r) => [r.id, r]));
    const rows = runs.map((r) => ({ ...r, answer: answers.get(r.executionId)?.answer_text ?? "", fanouts: JSON.parse(answers.get(r.executionId)?.fanouts ?? "[]"), screenshot: answers.get(r.executionId)?.screenshot_path ?? null, driver: answers.get(r.executionId)?.driver }));
    if (o.format === "csv") {
      const esc = (v) => `"${String(v ?? "").replace(/"/g, '""')}"`;
      body = ["executionId,runDate,engine,region,personaId,promptId,topicId,promptType,intent,brands,citations,answer", ...rows.map((r) => [r.executionId, r.runDate, r.engine, r.region, r.personaId, r.promptId, r.topicId, r.promptType, r.intent, r.brands.join("|"), r.citations.map((c) => c.url).join("|"), r.answer].map(esc).join(","))].join("\n");
    } else body = JSON.stringify(rows, null, 2);
  }
  if (o.out) {
    fs6.writeFileSync(o.out, body);
    console.log(pc3.green("\u2714 ") + o.out);
  } else console.log(body);
});
program.command("snapshot").description("Freeze the current config as a version (Profound: topic/tag/brand changes re-map history; snapshots keep a record).").option("--note <text>").action((o) => {
  const cfg = loadConfig();
  openDb().prepare(`INSERT INTO config_versions (yaml, note) VALUES (?, ?)`).run(YAML2.stringify(cfg), o.note ?? null);
  console.log(pc3.green("\u2714 snapshot saved"));
});
program.command("schedule").description("Print the command to run `getfound run` daily (Windows Task Scheduler / cron / launchd).").option("--hour <h>", "local hour", "6").action((o) => {
  const cwd = process.cwd();
  const h = Number(o.hour);
  console.log(pc3.bold("Daily run \u2014 pick your platform:\n"));
  console.log(pc3.cyan("Windows (Task Scheduler):"));
  console.log(`  schtasks /Create /SC DAILY /ST ${String(h).padStart(2, "0")}:00 /TN "GetFound AEO run" /TR "cmd /c cd /d \\"${cwd}\\" && npx getfound run"`);
  console.log(pc3.cyan("\nmacOS / Linux (cron):"));
  console.log(`  (crontab -l 2>/dev/null; echo "0 ${h} * * * cd '${cwd}' && npx getfound run >> .getfound/run.log 2>&1") | crontab -`);
  console.log(pc3.dim("\nRuns use your Chrome profile; the machine must be awake and logged in. Or pass --driver api for a headless, key-based run."));
});
program.command("config").description("Print the effective config (validated).").action(() => console.log(YAML2.stringify(ConfigSchema.parse(loadConfig()))));
registerGtmCommands(program);
program.parseAsync(process.argv).catch((err) => fail(err instanceof Error ? err.message : String(err)));
//# sourceMappingURL=cli.js.map