import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createInterface } from "node:readline/promises";
import { Command } from "commander";
import pc from "picocolors";
import YAML from "yaml";
import { ConfigSchema, ENGINE_IDS, PROMPT_TYPES, type EngineId, type PromptType } from "./config/schema.js";
import { configExists, dataDir, loadConfig, saveConfig, CONFIG_FILE } from "./config/load.js";
import { openDb, sinceToDate, todayET } from "./db/db.js";
import { generatePrompts } from "./prompts/generate.js";
import { validatePrompt, defaultIntent } from "./prompts/validate.js";
import { listPrompts, parsePromptsCsv, setPromptActive, upsertPrompts } from "./prompts/store.js";
import { reanalyzeAll } from "./analyze/pipeline.js";
import { ingestAnswer, jobBudget, planJobs, runAll, type RunEvent } from "./engines/run.js";
import { start, type StartDeps } from "./start.js";
import { currentPlatform, installSchedule, renderSchedule } from "./schedule.js";
import { siteAudit, renderAudit } from "./gtm/site-audit.js";
import { logsDir, pruneLogs } from "./logs.js";
import { collectWeekly, ensureLessonsInclude, LESSONS_INCLUDE, renderWeekly, writeWeekly } from "./report/weekly.js";
import { ENGINES } from "./engines/types.js";
import { findChrome, openChrome } from "./engines/browser/cdp.js";
import { loadSelectors, overriddenEngines, selectorsOverrideFile } from "./engines/browser/driver.js";
import { engineMatrix, renderMatrix } from "./engines/doctor.js";
import { enableDebug, readRunRecords, runHealth } from "./logs.js";
import { apiAvailable } from "./engines/api/index.js";
import { baselineInfo, buildSummary, promptBreakdown } from "./report/summary.js";
import { renderDashboard, pct } from "./report/format.js";
import { baselineNote } from "./report/fmt.js";
import { renderMarkdown } from "./report/markdown.js";
import { diagnose } from "./report/diagnose.js";
import { recommend } from "./report/recommend.js";
import { fetchSiteText, minimalConfig, proposeConfig } from "./init.js";
import { llmAvailable } from "./llm/client.js";
import { loadRuns } from "./metrics/query.js";
import { registerGtmCommands } from "./gtm/cli.js";
import { findGaps } from "./gtm/gaps/index.js";
import { pickSources } from "./gtm/gaps/collectors/index.js";
import { writeGaps } from "./gtm/gaps/report.js";

// node:sqlite prints an ExperimentalWarning on Node 22; keep the CLI output clean.
process.removeAllListeners("warning");
process.on("warning", (w) => {
  if (w.name !== "ExperimentalWarning") console.warn(w);
});

const program = new Command();
program
  .name("getfound")
  .description("Open-source GTM engine for AI startups: measure how AI answer engines mention, rank and cite your brand (AEO), audit the site, rank buyer questions, check articles, track links and tests, run the editorial desk — and keep the growth log.")
  .version("0.4.0")
  .option("--debug", "write swallowed errors to .getfound/logs/debug-<date>.log (same as GETFOUND_DEBUG=1)")
  .hook("preAction", (cmd) => {
    if (cmd.opts().debug) enableDebug();
  });

const fail = (msg: string): never => {
  console.error(pc.red("✖ ") + msg);
  process.exit(1);
};

function periodFilter(o: { since?: string; to?: string; topic?: string; tag?: string; engine?: string; persona?: string; region?: string; type?: string; intent?: string; includeTruncated?: boolean }) {
  return { from: sinceToDate(o.since, 30), to: o.to, topicId: o.topic, tag: o.tag, engine: o.engine, personaId: o.persona, region: o.region, promptType: o.type, intent: o.intent, includeTruncated: !!o.includeTruncated };
}

// ---------- init ----------
program
  .command("init")
  .description(`Create ${CONFIG_FILE}: brand, competitors, topics, personas (Claude proposes them from your site).`)
  .option("--from-url <url>", "your website; Claude reads it and proposes the whole config")
  .option("--brand <name>", "brand name (used with --from-url or for a minimal config)")
  .option("--category <text>", "market category (minimal config)")
  .option("--competitors <list>", "comma-separated competitor names to force-include")
  .option("--force", "overwrite an existing config")
  .option("-y, --yes", "do not prompt")
  .action(async (o) => {
    if (configExists() && !o.force) fail(`${CONFIG_FILE} already exists. Use --force to overwrite.`);
    let cfg;
    if (o.fromUrl) {
      const llm = llmAvailable();
      if (!llm.ok) fail("Claude is needed to propose a config: install Claude Code (`npm i -g @anthropic-ai/claude-code`) or set ANTHROPIC_API_KEY. Or run `getfound init --brand X --category Y` for a minimal config.");
      console.log(pc.dim(`Reading ${o.fromUrl} and asking Claude (${llm.via}) to propose category, topics, competitors and personas…`));
      cfg = await proposeConfig(o.fromUrl, "claude-sonnet-5-6", { brandName: o.brand, competitors: o.competitors?.split(",").map((s: string) => s.trim()) });
    } else if (o.brand && o.category) {
      cfg = minimalConfig(o.brand, o.fromUrl ? new URL(o.fromUrl).hostname : "", o.category, o.competitors?.split(",").map((s: string) => s.trim()).filter(Boolean));
    } else {
      const rl = createInterface({ input: process.stdin, output: process.stdout });
      const url = (await rl.question("Your website URL (blank for manual setup): ")).trim();
      if (url) {
        rl.close();
        console.log(pc.dim("Reading the site and asking Claude to propose a config…"));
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
    const db = openDb();
    db.prepare(`INSERT INTO config_versions (yaml, note) VALUES (?, 'init')`).run(YAML.stringify(cfg));
    console.log(pc.green("✔ ") + `wrote ${p}`);
    const inc = ensureLessonsInclude(process.cwd());
    if (inc !== "present") console.log(pc.green("✔ ") + (inc === "created" ? "created CLAUDE.md with" : "appended to CLAUDE.md") + ` the line \`${LESSONS_INCLUDE}\` so Claude reads your growth lessons (empty until \`getfound lessons --export\`)`);
    console.log(`  category:    ${cfg.category}`);
    console.log(`  brand:       ${cfg.brand.name} (${cfg.brand.domains.join(", ")})`);
    console.log(`  competitors: ${cfg.competitors.map((c) => c.name).join(", ") || "(none — add some!)"}`);
    console.log(`  topics:      ${cfg.topics.map((t) => t.name).join(" · ")}`);
    console.log(`  personas:    ${cfg.personas.map((t) => t.name).join(" · ") || "(none)"}`);
    const budget = jobBudget(cfg, cfg.topics.length * 10);
    console.log(`  daily run:   ${budget.overBudget ? pc.yellow(budget.line) : budget.line} ${pc.dim("(at 10 prompts per topic)")}`);
    console.log(pc.dim("\nReview the YAML (competitor list is a decision — wrong brands distort your share). Then: getfound prompts generate"));
  });

// ---------- prompts ----------
const prompts = program.command("prompts").description("Build and manage the prompt library (six types, intent tags).");
prompts
  .command("generate")
  .description("Generate prompts per topic with Claude (≈4 discovery, 1 competitor, 1 validation, 1 accuracy, 1 sentiment, 2 market perception per 10).")
  .option("--per-topic <n>", "prompts per topic", "10")
  .option("--topic <id>", "only this topic")
  .option("--types <list>", "comma-separated subset of: " + PROMPT_TYPES.join(","))
  .option("--dry-run", "print, do not save")
  .action(async (o) => {
    const cfg = loadConfig();
    const db = openDb();
    const drafts = await generatePrompts(cfg, { perTopic: Number(o.perTopic), topicIds: o.topic ? [o.topic] : undefined, types: o.types?.split(",") as PromptType[] | undefined });
    let errors = 0;
    const good = drafts.filter((d) => {
      const issues = validatePrompt(d, cfg);
      const errs = issues.filter((i) => i.level === "error");
      const tag = errs.length ? pc.red("✖") : issues.length ? pc.yellow("!") : pc.green("✔");
      console.log(`${tag} ${pc.dim(d.topicId.padEnd(16))} ${pc.cyan(d.type.padEnd(17))} ${d.text}`);
      for (const i of issues) console.log(`     ${i.level === "error" ? pc.red(i.message) : pc.yellow(i.message)}`);
      if (errs.length) errors++;
      return !errs.length;
    });
    if (o.dryRun) return;
    const r = upsertPrompts(db, good);
    const active = listPrompts(db).length;
    console.log(pc.green(`\n✔ saved ${r.added} new prompts (${r.existing} already existed${errors ? `, ${errors} rejected` : ""}). Total active: ${active}`));
    const budget = jobBudget(cfg, active);
    console.log(budget.overBudget ? pc.yellow("! " + budget.line) : pc.dim(budget.line));
    console.log(pc.dim("Next: getfound login   (one-time sign-in to the engines)  →  getfound run"));
  });
prompts
  .command("list")
  .option("--topic <id>")
  .option("--type <type>")
  .option("--tag <tag>")
  .option("--json", "JSON output")
  .action((o) => {
    const rows = listPrompts(openDb(), { topicId: o.topic, type: o.type, tag: o.tag });
    if (o.json) return console.log(JSON.stringify(rows, null, 2));
    for (const r of rows) console.log(`${pc.dim(r.id)}  ${r.topic_id.padEnd(16)} ${pc.cyan(r.type.padEnd(17))} ${r.intent.padEnd(13)} ${r.text}`);
    console.log(pc.dim(`${rows.length} prompts`));
  });
prompts
  .command("add <text>")
  .requiredOption("--topic <id>")
  .requiredOption("--type <type>", PROMPT_TYPES.join("|"))
  .option("--tags <list>", "comma-separated extra tags")
  .action((text, o) => {
    const cfg = loadConfig();
    const type = o.type as PromptType;
    const d = { text, topicId: o.topic, type, intent: defaultIntent(type), tags: [`intent:${defaultIntent(type)}`, `type:${type}`, ...(o.tags?.split(",") ?? [])] };
    const issues = validatePrompt(d, cfg);
    for (const i of issues) console.log(i.level === "error" ? pc.red("✖ " + i.message) : pc.yellow("! " + i.message));
    if (issues.some((i) => i.level === "error")) fail("prompt rejected");
    upsertPrompts(openDb(), [d]);
    console.log(pc.green("✔ added"));
  });
prompts
  .command("import <csv>")
  .description("Import CSV with columns topic,prompt,type,tags (tags separated by ;)")
  .action((file) => {
    const cfg = loadConfig();
    const drafts = parsePromptsCsv(fs.readFileSync(file, "utf8"));
    const good = drafts.filter((d) => {
      const errs = validatePrompt(d, cfg).filter((i) => i.level === "error");
      if (errs.length) console.log(pc.red(`✖ ${d.text} — ${errs.map((e) => e.message).join("; ")}`));
      return !errs.length;
    });
    const r = upsertPrompts(openDb(), good);
    console.log(pc.green(`✔ imported ${r.added} new (${r.existing} existing, ${drafts.length - good.length} rejected)`));
  });
prompts
  .command("validate")
  .description("Re-validate every prompt against the current config")
  .action(() => {
    const cfg = loadConfig();
    let bad = 0;
    for (const r of listPrompts(openDb())) {
      const issues = validatePrompt({ text: r.text, type: r.type, intent: r.intent, topicId: r.topic_id }, cfg);
      if (!issues.length) continue;
      if (issues.some((i) => i.level === "error")) bad++;
      console.log(`${pc.dim(r.id)} ${r.text}`);
      for (const i of issues) console.log(`   ${i.level === "error" ? pc.red(i.message) : pc.yellow(i.message)}`);
    }
    console.log(bad ? pc.red(`${bad} prompts with errors`) : pc.green("✔ no errors"));
  });
prompts
  .command("pause <id>")
  .action((id) => (setPromptActive(openDb(), id, false), console.log("paused")));
prompts
  .command("resume <id>")
  .action((id) => (setPromptActive(openDb(), id, true), console.log("resumed")));

// ---------- login / doctor ----------
program
  .command("login")
  .description("Open the dedicated GetFound Chrome profile on each engine so you can sign in once.")
  .option("--engines <list>", "comma-separated subset")
  .option("--check", "do not open tabs for sign-in; report which engines are already signed in")
  .action(async (o) => {
    const cfg = loadConfig();
    const engines = ((o.engines?.split(",") as EngineId[]) ?? cfg.engines).filter((e) => ENGINE_IDS.includes(e));
    if (o.check) {
      const chrome = await openChrome(cfg, { headless: false });
      const sels = loadSelectors();
      try {
        for (const e of engines) {
          const page = await chrome.context.newPage();
          let state = "signed in";
          try {
            await page.goto(ENGINES[e].url.replace(/\?.*$/, ""), { waitUntil: "domcontentloaded", timeout: 30000 });
            await page.waitForLoadState("networkidle", { timeout: 8000 }).catch(() => {});
            await page.waitForTimeout(1500);
            const urlWall = /\/auth\/login|accounts\.google\.com|\/login\b|\/signup\b/.test(page.url());
            const selWall = (await Promise.all((sels[e]?.loginWall ?? []).map((s) => page.locator(s).count()))).some((n) => n > 0);
            // Logged-in UIs never show a bare "Log in" / "Sign in" button.
            const textWall = await page.evaluate(() =>
              [...(globalThis as any).document.querySelectorAll("a,button")].some((el: any) => {
                const r = el.getBoundingClientRect();
                return r.width > 0 && r.height > 0 && /^(log ?in|sign ?in|sign ?up)$/i.test((el.textContent || "").trim());
              }),
            );
            if (urlWall || selWall || textWall) state = "NOT signed in";
          } catch (err) {
            state = `unreachable (${(err as Error).message.split("\n")[0]})`;
          }
          console.log(`${state.startsWith("signed") ? pc.green("✔") : pc.yellow("!")} ${e.padEnd(11)} ${state}`);
          await page.close();
        }
      } finally {
        await chrome.close();
      }
      console.log(pc.dim("Engines marked NOT signed in: run `getfound login` and sign in, then re-check."));
      return;
    }
    const chrome = await openChrome(cfg, { headless: false });
    for (const e of engines) {
      const page = await chrome.context.newPage();
      await page.goto(ENGINES[e].url.replace(/\?.*$/, ""), { waitUntil: "domcontentloaded" }).catch(() => {});
    }
    console.log(pc.green("✔ Chrome is open with one tab per engine."));
    console.log("  Sign in to each (ChatGPT, Perplexity, Gemini, Claude; Google for AI Mode). Close the window when done — sessions persist in the GetFound profile.");
    console.log(pc.dim("  Profile: " + (cfg.browser.profileDir ?? "~/.getfound/chrome-profile")));
    await chrome.browser.close().catch(() => {}); // disconnect only; Chrome stays open for the user
  });

program
  .command("doctor")
  .description("Check Chrome, Claude access, API keys, config, database and the last runs. --engines runs one neutral prompt through every engine (nothing stored).")
  .option("--engines [list]", "smoke-test capture on every configured engine (or a comma-separated subset): input found, answer read, citations collected")
  .option("--public", "with --engines: skip the sign-in requirement and only check that the prompt input is found")
  .action(async (o) => {
    const ok = (s: string) => console.log(pc.green("✔ ") + s),
      warn = (s: string) => console.log(pc.yellow("! ") + s);
    if (o.engines) {
      const cfg = loadConfig();
      const engines = typeof o.engines === "string" ? (o.engines.split(",") as EngineId[]) : undefined;
      if (engines) for (const e of engines) if (!ENGINE_IDS.includes(e)) fail(`unknown engine ${e}`);
      console.log(pc.dim(`Asking each engine "${"What were the main news stories today?"}" through your Chrome${o.public ? " (public: input only)" : ""}. Nothing is stored.`));
      const rows = await engineMatrix(cfg, { engines, public: !!o.public, onRow: (r) => console.log(`${r.failed ? pc.red("✖") : r.inconclusive ? pc.yellow("?") : pc.green("✔")} ${r.engine}`) });
      console.log("\n" + renderMatrix(rows, !!o.public));
      if (fs.existsSync(selectorsOverrideFile())) console.log(pc.dim(`selector overrides: ${selectorsOverrideFile()} (${overriddenEngines().join(", ") || "none"})`));
      if (rows.some((r) => r.failed)) process.exitCode = 1;
      return;
    }
    try {
      ok(`Chrome: ${findChrome()}`);
    } catch (e) {
      warn((e as Error).message);
    }
    const llm = llmAvailable();
    llm.ok ? ok(`Claude available via ${llm.via === "api" ? "ANTHROPIC_API_KEY" : "claude CLI"}`) : warn("Claude not available — set ANTHROPIC_API_KEY or install Claude Code (needed for prompt generation, brand discovery, sentiment, recommendations)");
    for (const e of ENGINE_IDS) console.log(`  ${apiAvailable(e) ? pc.green("api ") : pc.dim("ui  ")} ${e}`);
    if (configExists()) {
      try {
        const cfg = loadConfig();
        ok(`config: ${cfg.brand.name} · ${cfg.topics.length} topics · ${cfg.competitors.length} competitors · engines ${cfg.engines.join(",")}`);
        const db = openDb();
        const n = (db.prepare(`SELECT COUNT(*) n FROM executions`).get() as { n: number }).n;
        const active = listPrompts(db).length;
        ok(`db: ${active} active prompts · ${n} executions · ${path.join(dataDir(), "getfound.db")}`);
        const budget = jobBudget(cfg, active);
        (budget.overBudget ? warn : ok)(budget.line);
        const health = runHealth(readRunRecords(7));
        if (health.ok) ok(`last runs: ${health.notes[0] ?? "no selector misses, no blocked engines"}`);
        else for (const note of health.notes) warn(`last runs: ${note}`);
      } catch (e) {
        warn((e as Error).message);
      }
    } else warn(`no ${CONFIG_FILE} here — run getfound init`);
    console.log(pc.dim("Run `getfound doctor --engines` to smoke-test capture on every engine (requires `getfound login`)."));
  });

// ---------- run ----------
program
  .command("run")
  .description("Execute today's cycle: every active prompt × engine × region × persona. Idempotent per ET day; resumable.")
  .option("--engines <list>", "comma-separated subset of " + ENGINE_IDS.join(","))
  .option("--driver <d>", "cdp (your Chrome, default) | api (keys required)", "cdp")
  .option("--tag <tag>", "only prompts with this tag")
  .option("--topic <id>", "only this topic")
  .option("--limit <n>", "only the first n prompts (smoke test)")
  .option("--force", "re-run even if today's execution exists")
  .option("--no-llm", "skip Claude analysis (string matching only)")
  .option("--no-personas", "baseline only: skip the persona variants")
  .option("--plan", "show the execution matrix and exit")
  .action(async (o) => {
    const cfg = loadConfig();
    const db = openDb();
    const engines = o.engines ? (o.engines.split(",") as EngineId[]) : undefined;
    if (engines) for (const e of engines) if (!ENGINE_IDS.includes(e)) fail(`unknown engine ${e}`);
    const opts = { engines, driver: o.driver, tag: o.tag, topicId: o.topic, limit: o.limit ? Number(o.limit) : undefined, force: !!o.force, llm: o.llm !== false, personas: o.personas !== false };
    const { jobs, skipped } = planJobs(db, cfg, opts);
    const minutes = Math.round((jobs.length * 30) / 60);
    if (o.plan) {
      console.log(`${jobs.length} executions to run today (${skipped} already done) ≈ ${minutes} min. By engine: ${JSON.stringify(Object.fromEntries(Object.entries(jobs.reduce((a: Record<string, number>, j) => ((a[j.engine] = (a[j.engine] ?? 0) + 1), a), {}))))}`);
      const budget = jobBudget(cfg, listPrompts(db, { tag: o.tag, topicId: o.topic }).length, { engines, personas: opts.personas });
      console.log(budget.overBudget ? pc.yellow("! full matrix: " + budget.line) : pc.dim("full matrix: " + budget.line));
      return;
    }
    if (minutes > cfg.browser.maxDailyMinutes) console.log(pc.yellow(`! ${jobs.length} executions ≈ ${minutes} min, above browser.maxDailyMinutes (${cfg.browser.maxDailyMinutes}). Consider --no-personas, --limit or fewer engines.`));
    const out = await runAll(db, cfg, { ...opts, onEvent: runPrinter(cfg, o.driver, (s) => console.log(s)) });
    if (out.exitCode) process.exitCode = out.exitCode;
  });

/** The run's terminal output as an event handler, so `run`, `start` and `daily` print the same lines. */
function runPrinter(cfg: ReturnType<typeof loadConfig>, driver: string, print: (s: string) => void): (e: RunEvent) => void {
  let done = 0,
    total = 0;
  const t0 = Date.now();
  return (e) => {
    if (e.type === "plan") {
      total = e.total;
      print(pc.bold(`Running ${e.total} executions`) + pc.dim(` (${e.skipped} already done today) — ${Object.entries(e.byEngine).map(([k, v]) => `${k}:${v}`).join(" ")}`));
      if (e.total && driver !== "api") print(pc.dim(`Using your Chrome (GetFound profile), ${cfg.browser.parallelEngines ? "all engines at once" : "one engine at a time"}. Leave the window alone while it runs; ~20–40s per execution.`));
    } else if (e.type === "done") {
      done++;
      const r = e.result;
      const mark = r.status === "ok" ? (r.truncated ? pc.yellow("✔") : pc.green("✔")) : r.status === "empty" ? pc.yellow("∅") : r.status === "selector_miss" ? pc.red("?") : pc.red("✖");
      print(`${mark} ${String(done).padStart(3)}/${total} ${e.job.engine.padEnd(10)} ${pc.dim(e.job.promptId)} ${e.job.promptText.slice(0, 60).padEnd(60)} ${pc.dim(`${(e.ms / 1000).toFixed(0)}s · ${r.citations.length} cites${r.truncated ? " · truncated" : ""}`)}${r.error && r.status !== "ok" ? pc.red(" " + r.error) : ""}`);
    } else if (e.type === "engine-blocked") {
      print(pc.red(`✖ ${e.engine}: stopping this engine (${e.remaining} left) — ${e.reason}`));
    } else if (e.type === "finish") {
      const c = e.counts;
      const parts = [`${c.ok} ok`, c.empty ? `${c.empty} empty` : "", c.blocked ? pc.red(`${c.blocked} blocked`) : "", c.selector_miss ? pc.red(`${c.selector_miss} selector_miss`) : "", c.error ? pc.red(`${c.error} error`) : ""].filter(Boolean);
      print(pc.bold(`\nDone: ${parts.join(", ")} in ${((Date.now() - t0) / 60000).toFixed(1)} min.`) + pc.dim("  → getfound dashboard"));
      if (c.selector_miss) print(pc.yellow("  selector_miss: the page loaded without a wall but our selectors matched nothing. Run `getfound doctor --engines`; fix in ~/.getfound/selectors.json."));
      if (c.blocked) print(pc.yellow("  blocked: a login/captcha wall. Run `getfound login --check`."));
    }
  };
}

// ---------- start (the first hour) ----------
program
  .command("start <url>")
  .description("The first hour in one command: config from your site → site audit → prompts → a 3-prompt smoke run → fix list, prompt count and baseline date. Idempotent: re-running skips what is already done today.")
  .option("--force", "redo every step even if today's artifacts exist")
  .option("--login", "open the GetFound Chrome profile first so you can sign in to the engines")
  .option("--gaps", "also run the gap finder on the keyless public sources (no Chrome) so the first hour ends with the gap to start with")
  .action(async (url: string, o) => {
    const root = process.cwd();
    const deps: StartDeps = {
      findGaps: (u, cfg, db, onProgress) => findGaps(u, { cfg, db, sources: pickSources(undefined, cfg, { chrome: false }), maxPerSource: 60, onProgress }),
      writeGaps: (r) => writeGaps(r, root),
      root,
      today: todayET,
      configExists: () => configExists(root),
      loadConfig: () => loadConfig(root),
      saveConfig: (cfg) => saveConfig(cfg, root),
      openDb: () => openDb(root),
      llmAvailable,
      proposeConfig: async (u) => {
        const pages = await fetchSiteText(u);
        return { cfg: await proposeConfig(u, "claude-sonnet-5-6"), fetched: pages.length > 0 };
      },
      audit: (u, onProgress) => siteAudit(u, { max: 30, maxAll: 500, onProgress }),
      renderAudit,
      generatePrompts: (cfg) => generatePrompts(cfg, { perTopic: 10 }),
      validatePrompt,
      upsertPrompts,
      activePromptsByTopic: (db) => Object.fromEntries((db.prepare(`SELECT topic_id, COUNT(*) n FROM prompts WHERE active = 1 GROUP BY topic_id`).all() as { topic_id: string; n: number }[]).map((r) => [r.topic_id, r.n])),
      okRowsToday: (db) => (db.prepare(`SELECT COUNT(*) n FROM executions WHERE status = 'ok' AND run_date = ?`).get(todayET()) as { n: number }).n,
      findChrome: () => findChrome(configExists(root) ? loadConfig(root).browser.executablePath : undefined),
      profileSignedIn: () => profileHasCookies(configExists(root) ? loadConfig(root) : undefined),
      openLogin: async () => {
        const cfg = loadConfig(root);
        const chrome = await openChrome(cfg, { headless: false });
        for (const e of cfg.engines) {
          const page = await chrome.context.newPage();
          await page.goto(ENGINES[e].url.replace(/\?.*$/, ""), { waitUntil: "domcontentloaded" }).catch(() => {});
        }
        await chrome.browser.close().catch(() => {});
        const rl = createInterface({ input: process.stdin, output: process.stdout });
        await rl.question("Sign in to each engine in that window, close it, then press Enter here… ");
        rl.close();
      },
      run: (db, cfg, onLine) => runAll(db, cfg, { limit: 3, personas: false, onEvent: runPrinter(cfg, "cdp", onLine) }),
      scheduleHint: "getfound schedule --install   (daily run at 06:00; or `getfound run` by hand each day)",
    };
    const r = await start({ url, force: !!o.force, login: !!o.login, gaps: !!o.gaps, log: (l) => console.log(l) }, deps);
    console.log(r.closing);
    if (r.stopped) process.exitCode = 1;
    else if (r.run?.exitCode) process.exitCode = 2;
  });

/** Has the dedicated Chrome profile ever stored cookies (i.e. has anyone signed in there)? */
function profileHasCookies(cfg?: ReturnType<typeof loadConfig>): boolean {
  const dir = cfg?.browser.profileDir ?? path.join(os.homedir(), ".getfound", "chrome-profile");
  return ["Default/Cookies", "Default/Network/Cookies"].some((f) => fs.existsSync(path.join(dir, f)) && fs.statSync(path.join(dir, f)).size > 0);
}

// ---------- daily (what the scheduler runs) ----------
program
  .command("daily")
  .description("The scheduled job: `run`, then `doctor --engines`, logged to .getfound/logs/run-<date>.log (30-day retention). Exit 2 if the run had failures.")
  .option("--cwd <dir>", "project folder (schedulers start elsewhere)")
  .action(async (o) => {
    if (o.cwd) process.chdir(o.cwd);
    const cfg = loadConfig();
    const db = openDb();
    const dir = logsDir();
    pruneLogs(dir, /^run-\d{4}-\d{2}-\d{2}\.log$/, 30);
    const file = path.join(dir, `run-${todayET()}.log`);
    const print = (s: string) => {
      const plain = s.replace(/\x1b\[[0-9;]*m/g, "");
      console.log(s);
      fs.appendFileSync(file, plain + "\n");
    };
    print(`=== getfound daily ${new Date().toISOString()} ===`);
    const out = await runAll(db, cfg, { onEvent: runPrinter(cfg, "cdp", print) });
    print("");
    const rows = await engineMatrix(cfg, { onRow: (r) => print(`${r.failed ? "✖" : "✔"} ${r.engine}`) });
    print(renderMatrix(rows, false));
    print(`=== exit ${out.exitCode} ===`);
    if (out.exitCode) process.exitCode = out.exitCode;
  });

program
  .command("ingest")
  .description("Store an answer captured by other means (e.g. Claude in Chrome). Reads answer text from --file or stdin.")
  .requiredOption("--prompt <id>")
  .requiredOption("--engine <engine>")
  .option("--file <path>", "text file with the answer")
  .option("--citations <list>", "comma-separated URLs")
  .option("--fanouts <list>", "comma-separated search queries shown by the engine")
  .option("--persona <id>", "", "")
  .option("--region <r>")
  .option("--date <YYYY-MM-DD>")
  .option("--no-llm")
  .action(async (o) => {
    const cfg = loadConfig();
    const text = o.file ? fs.readFileSync(o.file, "utf8") : fs.readFileSync(0, "utf8");
    const id = await ingestAnswer(openDb(), cfg, { promptId: o.prompt, engine: o.engine, answerText: text, citations: o.citations?.split(",").map((s: string) => s.trim()).filter(Boolean), fanouts: o.fanouts?.split(",").map((s: string) => s.trim()).filter(Boolean), personaId: o.persona, region: o.region, date: o.date, driver: "claude-in-chrome", llm: o.llm !== false });
    console.log(pc.green(`✔ stored execution ${id}`));
  });

program
  .command("reanalyze")
  .description("Recompute mentions/citations/claims for stored answers (after changing brands, aliases, competitors or citation rules).")
  .option("--since <d>", "e.g. 30d")
  .option("--incomplete", "only answers whose Claude pass is pending or partial")
  .option("--no-llm")
  .action(async (o) => {
    const cfg = loadConfig();
    const n = await reanalyzeAll(openDb(), cfg, { since: o.since ? sinceToDate(o.since) : undefined, incomplete: !!o.incomplete, llm: o.llm !== false, onProgress: (i, n) => process.stdout.write(`\r${i}/${n}`) });
    console.log(pc.green(`\n✔ reanalyzed ${n} executions`));
  });

// ---------- dashboard & reports ----------
const filterOpts = (c: Command) =>
  c
    .option("--since <d>", "7d | 4w | YYYY-MM-DD (default 30d)")
    .option("--to <YYYY-MM-DD>")
    .option("--topic <id>")
    .option("--tag <tag>")
    .option("--engine <engine>")
    .option("--persona <id>", "'' for baseline only")
    .option("--region <r>")
    .option("--type <promptType>")
    .option("--intent <commercial|informational>")
    .option("--include-truncated", "count answers that were still growing at the timeout (excluded by default)");

filterOpts(program.command("dashboard").description("Terminal dashboard: visibility, rank, share of voice, position, citations, competitors, sentiment."))
  .option("--json", "machine-readable summary")
  .option("--md [file]", "write a Markdown report (default .getfound/reports/<date>.md)")
  .action((o) => {
    const cfg = loadConfig();
    const s = buildSummary(openDb(), cfg, periodFilter(o));
    if (o.json) return console.log(JSON.stringify(s, null, 2));
    if (o.md) {
      const file = typeof o.md === "string" ? o.md : path.join(dataDir(), "reports", `${todayET()}.md`);
      fs.mkdirSync(path.dirname(file), { recursive: true });
      fs.writeFileSync(file, renderMarkdown(s));
      console.log(pc.green("✔ ") + file);
      return;
    }
    console.log(renderDashboard(s));
  });

filterOpts(program.command("competitors").description("Head-to-head by topic: who AI names where you are absent."))
  .option("--json")
  .action((o) => {
    const cfg = loadConfig();
    const db = openDb();
    const f = periodFilter(o);
    const s = buildSummary(db, cfg, f);
    if (o.json) return console.log(JSON.stringify({ overall: s.competitors, topics: s.topics }, null, 2));
    console.log(pc.bold("Overall"));
    s.competitors.forEach((c, i) => console.log(`  #${i + 1} ${(c.brand === cfg.brand.name ? pc.cyan(c.brand) : c.brand).padEnd(30)} vis ${pct(c.visibility).padStart(5)}  sov ${pct(c.shareOfVoice).padStart(5)}  pos ${c.avgPosition?.toFixed(1) ?? "—"}`));
    for (const t of cfg.topics) {
      const runs = loadRuns(db, { ...f, topicId: t.id });
      if (!runs.length) continue;
      const sub = buildSummary(db, cfg, { ...f, topicId: t.id });
      console.log(pc.bold(`\n${t.name}`) + pc.dim(`  (${runs.length} runs)`));
      sub.competitors.slice(0, 6).forEach((c, i) => console.log(`  #${i + 1} ${(c.brand === cfg.brand.name ? pc.cyan(c.brand) : c.brand).padEnd(30)} ${pct(c.visibility).padStart(5)}`));
      const lost = runs.filter((r) => r.brands.length && !r.brands.some((b) => b.toLowerCase() === cfg.brand.name.toLowerCase()));
      if (lost.length) console.log(pc.dim(`  absent in ${lost.length}/${runs.length} answers that named a brand; they named: ${[...new Set(lost.flatMap((r) => r.brands))].slice(0, 6).join(", ")}`));
    }
  });

filterOpts(program.command("citations").description("Where AI's citations come from: categories, domains, your share, competitor pages to study."))
  .option("--category <c>", "only this category (owned|competition|social|earned_media|earned_institutions|pr_wire|other|custom)")
  .option("--json")
  .action((o) => {
    const cfg = loadConfig();
    const runs = loadRuns(openDb(), periodFilter(o));
    const cits = runs.flatMap((r) => r.citations.map((c) => ({ ...c, engine: r.engine, promptId: r.promptId }))).filter((c) => !o.category || c.category === o.category);
    if (o.json) return console.log(JSON.stringify(cits, null, 2));
    const byUrl = new Map<string, { n: number; category: string; engines: Set<string> }>();
    for (const c of cits) {
      const e = byUrl.get(c.url) ?? { n: 0, category: c.category, engines: new Set() };
      e.n++;
      e.engines.add(c.engine);
      byUrl.set(c.url, e);
    }
    console.log(pc.bold(`${cits.length} citations across ${runs.length} runs`));
    for (const [url, v] of [...byUrl.entries()].sort((a, b) => b[1].n - a[1].n).slice(0, 40)) console.log(`${String(v.n).padStart(4)}  ${v.category.padEnd(19)} ${[...v.engines].join(",").padEnd(22)} ${url}`);
  });

filterOpts(program.command("prompts-report").description("Per-prompt visibility (lowest first) — where you lose."))
  .option("--json")
  .action((o) => {
    const cfg = loadConfig();
    const rows = promptBreakdown(openDb(), cfg, periodFilter(o));
    if (o.json) return console.log(JSON.stringify(rows, null, 2));
    const bn = baselineNote(baselineInfo(openDb(), cfg));
    if (bn) console.log(pc.yellow("! " + bn));
    console.log(pc.dim(`${"vis".padStart(5)}  ${"first seen".padEnd(10)} ${"last seen".padEnd(10)} prompt`));
    for (const r of rows) console.log(`${pct(r.visibility).padStart(5)}  ${pc.dim((r.firstSeen ?? "never").padEnd(10))} ${pc.dim((r.lastSeen ?? "—").padEnd(10))} ${pc.dim(r.promptId)} ${pc.cyan(r.type.padEnd(17))} ${r.text.slice(0, 60).padEnd(60)} ${pc.dim(r.brandsSeen.join(", "))}`);
  });

program
  .command("diagnose")
  .description("Six-question visibility-drop diagnosis (platforms → topics → prompts → citations → scope → action).")
  .option("--window <days>", "compare last N days with the N before", "7")
  .option("--json")
  .action((o) => {
    const cfg = loadConfig();
    const d = diagnose(openDb(), cfg, { windowDays: Number(o.window) });
    console.log(o.json ? JSON.stringify(d, null, 2) : d.text);
  });

program
  .command("weekly")
  .description("The weekly page: numbers with intervals and the smallest detectable move, what changed, capture health, desk, tests, rules, one next action. Writes .getfound/reports/weekly-<date>.md.")
  .option("--no-write", "print only")
  .action((o) => {
    const cfg = loadConfig();
    const db = openDb();
    if (o.write === false) return console.log(renderWeekly(collectWeekly(db, cfg)));
    const r = writeWeekly(db, cfg);
    console.log(r.markdown);
    console.log(pc.green("✔ ") + r.path);
  });

program
  .command("recommend")
  .description("Weekly action brief (Claude): top opportunities, one of four actions each, owner, pages to study, measurable check.")
  .option("--since <d>", "data window (default 14d)")
  .option("--no-write", "print only")
  .action(async (o) => {
    const cfg = loadConfig();
    console.log(pc.dim("Asking Claude for this week's brief…"));
    const r = await recommend(openDb(), cfg, { since: o.since ? sinceToDate(o.since) : undefined, write: o.write !== false });
    console.log(r.markdown);
    if (r.path) console.log(pc.green("✔ ") + r.path);
  });

filterOpts(program.command("export").description("Export raw executions (with mentions and citations) or the summary."))
  .option("--format <f>", "json | csv | md", "json")
  .option("--out <file>")
  .action((o) => {
    const cfg = loadConfig();
    const db = openDb();
    const f = periodFilter(o);
    let body: string;
    if (o.format === "md") body = renderMarkdown(buildSummary(db, cfg, f));
    else {
      const runs = loadRuns(db, f);
      const answers = new Map((db.prepare(`SELECT id, answer_text, fanouts, screenshot_path, driver FROM executions`).all() as any[]).map((r) => [r.id, r]));
      const rows = runs.map((r) => ({ ...r, answer: answers.get(r.executionId)?.answer_text ?? "", fanouts: JSON.parse(answers.get(r.executionId)?.fanouts ?? "[]"), screenshot: answers.get(r.executionId)?.screenshot_path ?? null, driver: answers.get(r.executionId)?.driver }));
      if (o.format === "csv") {
        const esc = (v: unknown) => `"${String(v ?? "").replace(/"/g, '""')}"`;
        body = ["executionId,runDate,engine,region,personaId,promptId,topicId,promptType,intent,brands,citations,answer", ...rows.map((r) => [r.executionId, r.runDate, r.engine, r.region, r.personaId, r.promptId, r.topicId, r.promptType, r.intent, r.brands.join("|"), r.citations.map((c) => c.url).join("|"), r.answer].map(esc).join(","))].join("\n");
      } else body = JSON.stringify(rows, null, 2);
    }
    if (o.out) {
      fs.writeFileSync(o.out, body);
      console.log(pc.green("✔ ") + o.out);
    } else console.log(body);
  });

program
  .command("snapshot")
  .description("Freeze the current config as a version (Profound: topic/tag/brand changes re-map history; snapshots keep a record).")
  .option("--note <text>")
  .action((o) => {
    const cfg = loadConfig();
    openDb().prepare(`INSERT INTO config_versions (yaml, note) VALUES (?, ?)`).run(YAML.stringify(cfg), o.note ?? null);
    console.log(pc.green("✔ snapshot saved"));
  });

program
  .command("schedule")
  .description("Schedule `getfound daily` (run, then doctor --engines) every day: Windows Task Scheduler, launchd or cron. Prints the entry; --install writes it.")
  .option("--hour <h>", "local hour", "6")
  .option("--install", "write the scheduler entry after showing it")
  .option("--print", "only print the entry (default)")
  .action((o) => {
    const spec = { platform: currentPlatform(), hour: Number(o.hour), cwd: process.cwd(), nodePath: process.execPath, cliPath: fileURLToPath(import.meta.url) };
    const r = renderSchedule(spec);
    console.log(pc.bold(`Daily run at ${String(spec.hour).padStart(2, "0")}:00 (${spec.platform}):`));
    console.log(r.preview);
    for (const w of r.warnings) console.log(pc.yellow("! ") + w);
    if (!o.install) {
      console.log(pc.dim("\nRun `getfound schedule --install` to write this entry. Prefer the API driver for headless machines: schedule `getfound run --driver api` yourself."));
      return;
    }
    const result = installSchedule(r);
    console.log(pc.green("✔ ") + result);
    console.log(pc.dim(`The task runs \`getfound daily\`; check .getfound/logs/run-<date>.log tomorrow, or \`getfound doctor\` for the last 7 runs.`));
  });

program
  .command("config")
  .description("Print the effective config (validated).")
  .action(() => console.log(YAML.stringify(ConfigSchema.parse(loadConfig()))));

registerGtmCommands(program);

program.parseAsync(process.argv).catch((err) => fail(err instanceof Error ? err.message : String(err)));
