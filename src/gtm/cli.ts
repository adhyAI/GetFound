/** GTM commands: site audit, page check, question ranking, search performance, A/B, article check, growth log, desk, tracked links. */
import fs from "node:fs";
import path from "node:path";
import type { Command } from "commander";
import pc from "picocolors";
import { configExists, dataDir, loadConfig } from "../config/load.js";
import { openDb } from "../db/db.js";
import { renderAudit, siteAudit } from "./site-audit.js";
import { pageCheck, renderPageCheck } from "./page-check.js";
import { parseQuestionsCsv, rankQuestions, renderRanking } from "./questions.js";
import { renderPerformance, searchPerformance } from "./performance.js";
import { abRead, abSize } from "./ab.js";
import { checkArticle, renderArticleCheck } from "./article-check.js";
import { addLog, deskApprove, deskGet, deskList, deskQueue, deskSetStatus, isLogTab, lessons, listLog, LOG_TABS, renderDesk, renderLogRows, type DeskStatus, type LogTab } from "./log.js";
import { trackedLink } from "./links.js";
import { ensureLessonsInclude, exportLessons } from "../report/weekly.js";
import { findGaps, gapsBudget } from "./gaps/index.js";
import { pickSources } from "./gaps/collectors/index.js";
import { readLastGaps, writeGaps, type GapsResult } from "./gaps/report.js";
import { CHROME_SOURCES, FAILED_STATUSES, type Seeds } from "./gaps/types.js";
import { collectReviews, type ReviewSite } from "./gaps/collectors/review-sites.js";
import { applyGap, proposeApply, renderProposal } from "./gaps/apply.js";
import { saveConfig } from "../config/load.js";
import { createInterface } from "node:readline/promises";

const kv = (pairs: string[] | undefined): Record<string, unknown> => Object.fromEntries((pairs ?? []).map((p) => { const i = p.indexOf("="); if (i < 1) throw new Error(`--set expects key=value, got "${p}"`); const v = p.slice(i + 1); return [p.slice(0, i), /^-?\d+(\.\d+)?$/.test(v) ? Number(v) : v]; }));
const parseData = (o: { json?: string; set?: string[] }) => ({ ...(o.json ? JSON.parse(o.json) : {}), ...kv(o.set) });
const db = () => {
  if (!configExists()) throw new Error("No getfound.config.yaml here. Run `getfound init` first (the log and desk live in .getfound/getfound.db).");
  return openDb();
};

/** Collect, cluster and score for one site; shared by `gaps` and `gaps --apply` when no report exists yet. */
async function runGaps(u: string, cfg: ReturnType<typeof loadConfig> | undefined, o: { sources?: string; chrome?: boolean; max?: string }): Promise<GapsResult> {
  const sources = pickSources(o.sources ? String(o.sources).split(",").map((s: string) => s.trim()).filter(Boolean) : undefined, cfg, { chrome: o.chrome !== false });
  const chromeSites = sources.filter((x) => (CHROME_SOURCES as readonly string[]).includes(x)) as ReviewSite[];
  if (chromeSites.length && !cfg) throw new Error(`Review sites (${chromeSites.join(", ")}) are read through the GetFound Chrome profile, which needs a getfound.config.yaml. Run \`getfound init\` first or pass --no-chrome.`);
  const b = gapsBudget(sources, cfg?.competitors.length || 3);
  process.stderr.write(pc.dim(`  about ${b.requests} requests to public APIs${b.chromePages ? ` and ${b.chromePages} review pages through Chrome` : ""}, roughly ${Math.max(1, Math.round(b.seconds / 60))} min including Claude${cfg ? "" : "; no getfound.config.yaml here, so evidence is not stored and no competitors are known"}\n`));
  const say = (m: string) => process.stderr.write(pc.dim(`  ${m}\n`));
  const chrome = chromeSites.length && cfg ? async (seeds: Seeds, redditBlocked: boolean) => collectReviews(seeds, cfg, { sites: redditBlocked ? [...chromeSites, "reddit"] : chromeSites, onProgress: say }) : undefined;
  return findGaps(u, { cfg, db: cfg ? openDb() : undefined, sources, maxPerSource: Number(o.max ?? 150), chrome, onProgress: say });
}

export function registerGtmCommands(program: Command): void {
  program
    .command("gaps <url>")
    .description("Find the gap to start with: public evidence of pain (Hacker News, Stack Exchange, GitHub issues, Reddit, App Store reviews, search suggestions) clustered into problems and matched to what the product does. Every quote linked; blocked sources reported as such. Writes .getfound/reports/gaps-<host>-<date>.md")
    .option("--sources <list>", "comma-separated sources (default: every keyless HTTP source, or gtm.gaps.sources)")
    .option("--max <n>", "most items per source", "150")
    .option("--no-chrome", "skip the review sites read through Chrome (g2, capterra, trustpilot, producthunt)")
    .option("--json", "print the JSON result instead of Markdown")
    .option("--apply", "after reading the report: write personas, topics and prompts from one gap (asks per item; uses today's saved report when there is one)")
    .option("--gap <n>", "which gap to apply (rank in the report)", "1")
    .option("--yes", "with --apply: skip the per-item questions (for scripts; otherwise a terminal is needed)")
    .action(async (url: string, o) => {
      const u = /^https?:\/\//i.test(url) ? url : `https://${url}`;
      const cfg = configExists() ? loadConfig() : undefined;
      if (o.apply) {
        if (!cfg) throw new Error("--apply writes getfound.config.yaml and prompts, so it needs a config. Run `getfound init` first.");
        if (!o.yes && !process.stdin.isTTY) throw new Error("--apply asks for a yes per item, which needs a terminal; pass --yes to apply every item without asking.");
        const host = new URL(u).host.replace(/^www\./, "");
        const last = readLastGaps(undefined, host);
        let r: GapsResult;
        if (last) {
          r = last.result;
          console.error(pc.dim(`using ${last.path} (run without --apply to collect again)`));
        } else {
          console.error(pc.dim("no saved gap report for this site yet; collecting first"));
          r = await runGaps(u, cfg, o);
          const w = writeGaps(r);
          console.log(w.markdown);
          console.error(pc.dim(`saved ${w.md}`));
        }
        const ranked = r.gaps.filter((g) => !g.thin);
        const pool = ranked.length ? ranked : r.gaps;
        const n = Math.max(1, Number(o.gap) || 1);
        const gap = pool[n - 1];
        if (!gap) throw new Error(pool.length ? `the report has ${pool.length} gap${pool.length === 1 ? "" : "s"}; --gap ${n} does not exist` : "the report has no gaps to apply (no clusters, or clustering did not run)");
        if (!ranked.length) console.error(pc.yellow("  every gap is thin (fewer than 5 items); applying one is a guess, not a finding"));
        const proposal = proposeApply(cfg, gap, { date: r.date, card: r.card, evidence: r.evidence });
        console.log(renderProposal(proposal));
        console.log("");
        const ask = async (q: string, enabled: boolean) => {
          if (!enabled) return false;
          if (o.yes) return true;
          const rl = createInterface({ input: process.stdin, output: process.stdout });
          const a = (await rl.question(`${q} [y/N] `)).trim().toLowerCase();
          rl.close();
          return a === "y" || a === "yes";
        };
        const choices = {
          personas: await ask(`Add ${proposal.personas.length} persona${proposal.personas.length === 1 ? "" : "s"} to getfound.config.yaml?`, proposal.personas.length > 0),
          topics: await ask(`Add ${proposal.topics.length} topic${proposal.topics.length === 1 ? "" : "s"}?`, proposal.topics.length > 0),
          prompts: await ask(`Add ${proposal.prompts.length} prompts to the library (their topics are added too)?`, proposal.prompts.length > 0),
        };
        const out = applyGap(cfg, openDb(), proposal, choices, { saveConfig: (c) => saveConfig(c) });
        if (!choices.personas && !choices.topics && !choices.prompts) {
          console.log(pc.dim("Nothing applied."));
          return;
        }
        console.log(`${out.personasAdded} persona(s), ${out.topicsAdded} topic(s) ${out.configChanged ? "written to getfound.config.yaml (snapshot saved)" : "(config unchanged)"}; prompts: ${out.prompts.added} added, ${out.prompts.existing} already there; products log row #${out.logId}.`);
        console.log(pc.dim("Next: `getfound prompts validate`, then `getfound reanalyze` if topics changed, then `getfound run`. The gap stays a hypothesis until five conversations or one post confirm it."));
        return;
      }
      const r = await runGaps(u, cfg, o);
      if (o.json) console.log(JSON.stringify(r, null, 2));
      if (cfg) {
        const w = writeGaps(r);
        if (!o.json) console.log(w.markdown);
        console.error(pc.dim(`saved ${w.md}`));
      } else if (!o.json) {
        const { renderGaps } = await import("./gaps/report.js");
        console.log(renderGaps(r));
      }
      const failed = r.sources.filter((s) => FAILED_STATUSES.includes(s.status));
      if (failed.length === r.sources.length && r.sources.length) {
        console.error(pc.red(`✖ every source failed (${failed.map((s) => `${s.source}: ${s.status}`).join(", ")}); no evidence is not a result`));
        process.exitCode = 2;
      }
    });

  program
    .command("audit <url>")
    .description("Site audit for search and AI answers: robots, sitemap, status and canonical of every page, a sample read in depth, problems ranked reachable → one address → indexed → readable → distinct → useful.")
    .option("--max <n>", "pages to read in depth", "60")
    .option("--all <n>", "sitemap addresses to status-check", "1000")
    .option("--render", "read the sample through Chrome so JavaScript-only pages show their text")
    .option("--json", "print the full report as JSON")
    .option("--out <file>", "also save the Markdown report (default .getfound/reports/audit-<host>-<date>.md when a config exists)")
    .action(async (url: string, o) => {
      let deep;
      let close: (() => Promise<void>) | undefined;
      if (o.render) {
        if (!configExists()) throw new Error("--render needs a getfound.config.yaml (for the Chrome settings). Run without --render or `getfound init` first.");
        const { renderedFetcher } = await import("./render.js");
        const r = await renderedFetcher(loadConfig());
        deep = r.fetch;
        close = r.close;
      }
      try {
        const report = await siteAudit(url, { max: Number(o.max), maxAll: Number(o.all), deepFetcher: deep, onProgress: (m) => process.stderr.write(pc.dim(`  ${m}\n`)) });
        const md = renderAudit(report);
        console.log(o.json ? JSON.stringify(report, null, 2) : md);
        let out: string | undefined = o.out;
        if (!out && configExists()) {
          const dir = path.join(dataDir(), "reports");
          fs.mkdirSync(dir, { recursive: true });
          out = path.join(dir, `audit-${new URL(report.site).host}-${report.checked}.md`);
        }
        if (out) {
          fs.writeFileSync(out, md + "\n\n```json\n" + JSON.stringify(report, null, 2) + "\n```\n");
          console.error(pc.dim(`saved ${out}`));
        }
      } finally {
        await close?.();
      }
    });

  program
    .command("page-check <urls...>")
    .description("Three gates for a page you want AI to cite: can it be fetched (robots, status, noindex, canonical), would it be chosen (title, description, sources, date), can the answer be lifted (headings, first sentences, tables, specifics).")
    .option("--json")
    .action(async (urls: string[], o) => {
      const results = [];
      for (const u of urls) results.push(await pageCheck(u));
      if (o.json) console.log(JSON.stringify(results, null, 2));
      else console.log(results.map(renderPageCheck).join("\n\n"));
      if (!results.every((r) => r.ok)) process.exitCode = 1;
    });

  const questions = program.command("questions").description("Question map: rank buyer questions by fit (×2), proof, win and demand.");
  questions
    .command("rank <csv>")
    .description("Rank a CSV with columns question, fit, proof, win, demand (0–5; demand may be blank = unknown). Fit < 3 or proof < 2 = skip.")
    .option("--json")
    .option("--log", "add the ranked rows to the growth log (questions tab)")
    .action((file: string, o) => {
      const ranked = rankQuestions(parseQuestionsCsv(fs.readFileSync(file, "utf8")));
      console.log(o.json ? JSON.stringify(ranked, null, 2) : renderRanking(ranked));
      if (o.log) {
        const d = db();
        for (const r of ranked) addLog(d, "questions", { question: r.question, buyer: r.buyer, stage: r.stage, source: r.source, demand: r.demand, fit: r.fit, proof: r.proof, win: r.win, page: r.page, format: r.format, score: r.score, verdict: r.verdict });
        console.error(pc.dim(`logged ${ranked.length} questions`));
      }
    });

  program
    .command("performance <pagesCsv>")
    .description("Sort a Search Console export (Pages or Queries CSV) into: falling → refresh, close (position 4–15) → improve, seen-not-clicked → title, weak → proof and links, working, too early.")
    .option("--before <csv>", "the same export for the previous period")
    .option("--min <n>", "impressions below which a row is 'too early'", "100")
    .option("--json")
    .action((file: string, o) => {
      const r = searchPerformance(fs.readFileSync(file, "utf8"), o.before ? fs.readFileSync(o.before, "utf8") : undefined, Number(o.min));
      console.log(o.json ? JSON.stringify(r, null, 2) : renderPerformance(r));
    });

  const ab = program.command("ab").description("Plan and read an A/B test honestly.");
  ab.command("size <base> <target>")
    .description("People needed per version to see base → target (rates as 0.02 0.03) at 95% confidence, 80% power.")
    .action((b: string, t: string) => console.log(`${abSize(Number(b), Number(t)).toLocaleString()} people per version`));
  ab.command("read <nA> <convA> <nB> <convB>")
    .description("Verdict for visitors and conversions of A then B: proven / not proven / hint only.")
    .option("--log <bet>", "record the result in the growth log (tests tab) with this bet text")
    .action((na: string, ca: string, nb: string, cb: string, o) => {
      const r = abRead(Number(na), Number(ca), Number(nb), Number(cb));
      console.log(r.text);
      if (o.log) {
        addLog(db(), "tests", { bet: o.log, n_a: Number(na), conv_a: Number(ca), n_b: Number(nb), conv_b: Number(cb), verdict: r.verdict, ahead: r.ahead, p: Number.isNaN(r.p) ? null : Number(r.p.toFixed(4)) });
        console.error(pc.dim("logged to tests"));
      }
    });

  const article = program.command("article").description("Articles that answer one buyer question.");
  article
    .command("check <file>")
    .description("Mechanical checks on a Markdown article: front matter, 40–60 word answer first, tables without empty cells, alt text, sources, link words, disclosure, filler, em dashes, placeholders.")
    .option("--site <domain>", "your domain, to tell own links from sources")
    .option("--json")
    .action((file: string, o) => {
      const r = checkArticle(fs.readFileSync(file, "utf8"), o.site ?? (configExists() ? loadConfig().brand.domains[0] : ""));
      console.log(o.json ? JSON.stringify(r, null, 2) : renderArticleCheck(r));
      if (!r.ready) process.exitCode = 1;
    });

  const log = program.command("log").description(`Growth log in .getfound/getfound.db. Tabs: ${Object.keys(LOG_TABS).join(", ")}. Add rows, never overwrite; real counts only, blank for unknown.`);
  log
    .command("add <tab>")
    .description("Add a row. Give fields with --set key=value (repeatable) and/or --json '{...}'.")
    .option("--set <kv...>", "key=value pairs")
    .option("--json <obj>", "JSON object")
    .action((tab: string, o) => {
      if (!isLogTab(tab)) throw new Error(`Unknown tab "${tab}". Tabs: ${Object.keys(LOG_TABS).join(", ")}`);
      const id = addLog(db(), tab, parseData(o));
      console.log(pc.green(`✔ ${tab} row ${id}`));
    });
  log
    .command("list [tab]")
    .description("Show rows (newest first).")
    .option("--since <date>", "YYYY-MM-DD")
    .option("--limit <n>", "", "50")
    .option("--where <kv...>", "key=value filters on the row data")
    .option("--json")
    .action((tab: string | undefined, o) => {
      if (tab && !isLogTab(tab)) throw new Error(`Unknown tab "${tab}". Tabs: ${Object.keys(LOG_TABS).join(", ")}`);
      const rows = listLog(db(), tab as LogTab | undefined, { since: o.since, limit: Number(o.limit), where: o.where ? kv(o.where) : undefined });
      console.log(o.json ? JSON.stringify(rows, null, 2) : renderLogRows(rows));
    });
  log
    .command("tabs")
    .description("Columns each tab expects.")
    .action(() => {
      for (const [t, cols] of Object.entries(LOG_TABS)) console.log(`${pc.bold(t.padEnd(11))} ${cols.join(", ")}`);
    });

  program
    .command("lessons")
    .description("Reusable lessons from the growth log: rules are followed, hints are tried again, retired ones are kept for the record.")
    .option("--kind <kind>", "hint | rule | retired")
    .option("--json")
    .option("--export", "write rules and retired lessons to .getfound/LESSONS.md (included from CLAUDE.md, ≈40 lines max)")
    .action((o) => {
      if (o.export) {
        const file = exportLessons(db(), loadConfig());
        const inc = ensureLessonsInclude(process.cwd());
        console.log(pc.green("✔ ") + `wrote ${file}` + (inc === "present" ? "" : inc === "created" ? " and created CLAUDE.md including it" : " and added the include line to CLAUDE.md"));
        return;
      }
      const rows = lessons(db(), o.kind);
      console.log(o.json ? JSON.stringify(rows, null, 2) : renderLogRows(rows));
    });

  const desk = program.command("desk").description("Editorial desk: articles waiting for you. Writers queue; only you approve.");
  desk
    .command("list")
    .option("--status <s>", "review | approved | changes | dropped | published")
    .option("--json")
    .action((o) => {
      const rows = deskList(db(), o.status as DeskStatus | undefined);
      console.log(o.json ? JSON.stringify(rows, null, 2) : renderDesk(rows));
    });
  desk
    .command("show <id>")
    .description("Print the article (JSON) or its body with --body.")
    .option("--body", "print body_md only")
    .action((id: string, o) => {
      const a = deskGet(db(), id);
      if (!a) throw new Error(`no article ${id}`);
      console.log(o.body ? String(a.data.body_md ?? a.data.body ?? "") : JSON.stringify(a, null, 2));
    });
  desk
    .command("queue <file>")
    .description("Queue an article JSON file (article-format) for review.")
    .action((file: string) => {
      const id = deskQueue(db(), JSON.parse(fs.readFileSync(file, "utf8")));
      console.log(pc.green(`✔ queued ${id} (status review)`));
    });
  desk
    .command("approve <id>")
    .description("Owner only: approve an article. Agents cannot do this through MCP.")
    .option("--note <text>")
    .action((id: string, o) => {
      deskApprove(db(), id, o.note);
      console.log(pc.green(`✔ ${id} approved`));
    });
  desk
    .command("status <id> <status>")
    .description("Set review | changes | dropped | published (published needs a prior approval; pass --url).")
    .option("--note <text>", "for 'changes': what to fix")
    .option("--url <url>", "live address when published")
    .action((id: string, status: string, o) => {
      deskSetStatus(db(), id, status as DeskStatus, { note: o.note, url: o.url });
      console.log(pc.green(`✔ ${id} → ${status}`));
    });

  program
    .command("link <pageUrl>")
    .description("Tracked link for one published version: utm_campaign=<product>-<yyyy>-<mm>, utm_content=<angle>-<format>-<version>-<mmdd>, plus the partner link with the same code as sub-id.")
    .requiredOption("--angle <code>", "three-letter angle code")
    .requiredOption("--format <f>", "post | carousel | reel | video | blog | email | reddit | event")
    .requiredOption("--variant <v>", "a | b | ... (the version of the piece)")
    .requiredOption("--source <s>", "linkedin | email | youtube | reddit | event | ...")
    .option("--product <name>", "defaults to the brand name in config")
    .option("--medium <m>", "defaults by source: social | email | event | referral")
    .option("--affiliate <url>", "partner/referral link (defaults to gtm.tracking.affiliateUrl)")
    .option("--affiliate-param <p>", "sub-id parameter (defaults to gtm.tracking.affiliateParam)")
    .option("--log <piece>", "record this version in the growth log (content tab) with a short name")
    .option("--json")
    .action((pageUrl: string, o) => {
      const cfg = configExists() ? loadConfig() : undefined;
      const product = o.product ?? cfg?.brand.name;
      if (!product) throw new Error("--product is needed when there is no getfound.config.yaml");
      const r = trackedLink({ pageUrl, product, angle: o.angle, format: o.format, version: o.variant, source: o.source, medium: o.medium, affiliateUrl: o.affiliate ?? (cfg?.gtm.tracking.affiliateUrl || undefined), affiliateParam: o.affiliateParam ?? cfg?.gtm.tracking.affiliateParam });
      if (o.json) console.log(JSON.stringify(r, null, 2));
      else {
        console.log(pc.bold("Page link:   ") + r.pageLink);
        if (r.affiliateLink) console.log(pc.bold("Partner link:") + " " + r.affiliateLink);
        console.log(pc.dim(`code ${r.utmContent} · campaign ${r.utmCampaign}`));
      }
      if (o.log) {
        addLog(db(), "content", { date: new Date().toISOString().slice(0, 10), piece: o.log, channel: o.source, tracking_code: r.utmContent, link: r.pageLink });
        console.error(pc.dim("logged to content"));
      }
    });
}
