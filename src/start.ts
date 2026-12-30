/**
 * `getfound start <url>`: the first hour as one command. A thin chain over the existing command
 * functions, injected through `deps` so every failure row in the table below has a test.
 *
 *   config check ─▶ init --from-url ─▶ audit ─▶ [--gaps: gap finder] ─▶ prompts generate ─▶ run --limit 3 --no-personas ─▶ closing block
 *
 *   step             failure                       prints                                              continues?
 *   config check     config exists, no --force     "Config exists; keeping it."                         yes
 *   init             site unreachable              config proposed from the domain name only            yes
 *   init             Claude unavailable            write the config by hand or run init later           STOPS
 *   audit            fetch errors                  report saved with notChecked; fixes from what read    yes
 *   gaps (--gaps)    Claude unavailable / error    "run getfound gaps <url> later"; step is opt-in        yes
 *   prompts          Claude unavailable            "Skipped prompt generation"; smoke run skipped        yes
 *   run              Chrome not found              "Chrome not found"; measurement not started           yes
 *   run              no engine signed in           "run getfound login, then getfound run"               yes
 *   run              blocked / selector_miss       per-engine row with the fix command                   yes
 *
 * Idempotent: each step checks for today's artifact and says "already done, skipping" unless --force.
 * Never opens Chrome for login unless --login.
 */
import fs from "node:fs";
import path from "node:path";
import type { Config } from "./config/schema.js";
import type { DB } from "./db/db.js";
import type { PromptDraft } from "./prompts/validate.js";
import type { AuditReport } from "./gtm/site-audit.js";
import type { RunOutcome } from "./engines/run.js";
import type { GapsResult } from "./gtm/gaps/report.js";

export interface StartDeps {
  root: string;
  today: () => string;
  configExists: () => boolean;
  loadConfig: () => Config;
  saveConfig: (cfg: Config) => string;
  openDb: () => DB;
  llmAvailable: () => { ok: boolean; via: string };
  /** init --from-url; throws when Claude is unavailable; `fetched` false when the site could not be read */
  proposeConfig: (url: string) => Promise<{ cfg: Config; fetched: boolean }>;
  audit: (url: string, onProgress: (m: string) => void) => Promise<AuditReport>;
  renderAudit: (r: AuditReport) => string;
  generatePrompts: (cfg: Config) => Promise<PromptDraft[]>;
  validatePrompt: (d: PromptDraft, cfg: Config) => { level: string; message: string }[];
  upsertPrompts: (db: DB, drafts: PromptDraft[]) => { added: number; existing: number };
  activePromptsByTopic: (db: DB) => Record<string, number>;
  okRowsToday: (db: DB) => number;
  findChrome: () => string;
  /** Has the GetFound Chrome profile ever been signed in to (cookies present)? */
  profileSignedIn: () => boolean;
  /** --login: open the profile with one tab per engine and wait for the person */
  openLogin: () => Promise<void>;
  run: (db: DB, cfg: Config, onLine: (s: string) => void) => Promise<RunOutcome>;
  /** schedule hint for the closing block */
  scheduleHint: string;
  /** --gaps: the gap finder on the keyless HTTP sources only (no Chrome), small budget; optional until the live check passes */
  findGaps?: (url: string, cfg: Config, db: DB, onProgress: (m: string) => void) => Promise<GapsResult>;
  writeGaps?: (r: GapsResult) => { md: string };
}

export interface StartOptions {
  url: string;
  force?: boolean;
  login?: boolean;
  /** run the gap finder after the audit (off by default: it adds minutes and needs Claude) */
  gaps?: boolean;
  log?: (line: string) => void;
}

export type StepName = "config" | "audit" | "gaps" | "prompts" | "run";
export interface StepResult {
  step: StepName;
  status: "done" | "skipped" | "failed" | "stopped";
  message: string;
}

export interface StartResult {
  steps: StepResult[];
  stopped: boolean;
  config: Config | null;
  auditPath: string | null;
  topFixes: { problem: string; fix: string; example: string }[];
  /** --gaps: the top ranked gap, a hypothesis, with the report path */
  gap: { label: string; who: string; score: number | null; evidence: number; path: string; thin: boolean } | null;
  prompts: number;
  run: RunOutcome | null;
  enginesAnswered: string[];
  enginesFailed: { engine: string; status: string; fix: string }[];
  baselineDate: string;
  nextCommand: string;
  closing: string;
}

export const normalizeUrl = (u: string) => (/^https?:\/\//i.test(u) ? u : `https://${u}`);

export function addDays(date: string, n: number): string {
  const d = new Date(date + "T12:00:00Z");
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

export function topFixes(r: AuditReport, n = 3): { problem: string; fix: string; example: string }[] {
  return [...r.issues].sort((a, b) => a.level - b.level || b.count - a.count).slice(0, n).map((i) => ({ problem: i.problem, fix: i.fix, example: i.examples[0] ?? "" }));
}

export async function start(opts: StartOptions, deps: StartDeps): Promise<StartResult> {
  const say = opts.log ?? (() => {});
  const url = normalizeUrl(opts.url);
  const today = deps.today();
  const steps: StepResult[] = [];
  const res: StartResult = { steps, stopped: false, config: null, auditPath: null, topFixes: [], gap: null, prompts: 0, run: null, enginesAnswered: [], enginesFailed: [], baselineDate: addDays(today, 7), nextCommand: "getfound run", closing: "" };
  const step = (s: StepResult) => {
    steps.push(s);
    say(`${s.status === "done" ? "✔" : s.status === "skipped" ? "·" : "✖"} ${s.step}: ${s.message}`);
  };

  // 1. config
  let cfg: Config | null = null;
  if (deps.configExists() && !opts.force) {
    cfg = deps.loadConfig();
    step({ step: "config", status: "skipped", message: "Config exists; keeping it. (--force to propose a new one)" });
  } else {
    const llm = deps.llmAvailable();
    if (!llm.ok) {
      step({ step: "config", status: "stopped", message: "Claude not available (no ANTHROPIC_API_KEY and no `claude` CLI); write getfound.config.yaml by hand (`getfound init --brand X --category Y`) or run `getfound init --from-url` later." });
      res.stopped = true;
      res.nextCommand = "getfound init --brand <name> --category <category>";
      res.closing = renderClosing(res, today);
      return res;
    }
    say(`Reading ${url} and asking Claude (${llm.via}) to propose the config…`);
    const { cfg: proposed, fetched } = await deps.proposeConfig(url);
    cfg = proposed;
    const p = deps.saveConfig(cfg);
    step({ step: "config", status: "done", message: fetched ? `wrote ${p}: ${cfg.topics.length} topics, ${cfg.competitors.length} competitors, ${cfg.personas.length} personas. Review it: competitors are a decision.` : `Could not read ${url}; proposed the config from the domain name only. Review ${p} before trusting the prompts.` });
  }
  res.config = cfg;
  const db = deps.openDb();

  // 2. audit
  const host = (() => {
    try {
      return new URL(url).host;
    } catch {
      return "site";
    }
  })();
  const reportsDir = path.join(deps.root, ".getfound", "reports");
  const auditPath = path.join(reportsDir, `audit-${host}-${today}.md`);
  if (fs.existsSync(auditPath) && !opts.force) {
    step({ step: "audit", status: "skipped", message: `today's audit already saved: ${auditPath}` });
    res.auditPath = auditPath;
    try {
      const m = /```json\n([\s\S]*?)\n```/.exec(fs.readFileSync(auditPath, "utf8"));
      if (m) res.topFixes = topFixes(JSON.parse(m[1]) as AuditReport);
    } catch {
      /* fixes stay empty; the report file is still there */
    }
  } else {
    try {
      const r = await deps.audit(url, (m) => say(`  ${m}`));
      fs.mkdirSync(reportsDir, { recursive: true });
      fs.writeFileSync(auditPath, deps.renderAudit(r) + "\n\n```json\n" + JSON.stringify(r, null, 2) + "\n```\n");
      res.auditPath = auditPath;
      res.topFixes = topFixes(r);
      step({ step: "audit", status: "done", message: `${r.issues.length} problems found${r.notChecked.length ? ` (${r.notChecked.length} checks could not run)` : ""}; report saved to ${auditPath}` });
    } catch (err) {
      step({ step: "audit", status: "failed", message: `audit failed: ${(err as Error).message.split("\n")[0]}. Run \`getfound audit ${url}\` later.` });
    }
  }

  // 2b. gaps (opt-in)
  if (opts.gaps) {
    const gapsPath = path.join(reportsDir, `gaps-${host.replace(/^www\./, "")}-${today}.md`);
    if (!deps.findGaps || !deps.writeGaps) step({ step: "gaps", status: "skipped", message: "gap finder not available in this build" });
    else if (fs.existsSync(gapsPath) && !opts.force) step({ step: "gaps", status: "skipped", message: `today's gap report already saved: ${gapsPath}` });
    else if (!deps.llmAvailable().ok) step({ step: "gaps", status: "failed", message: "Skipped the gap finder (Claude not available); run `getfound gaps <url>` when it is." });
    else {
      say("Gap finder: public evidence from Hacker News, Stack Exchange, GitHub, Reddit, the App Store and search suggestions (a few minutes; review sites through Chrome are left for `getfound gaps`).");
      try {
        const r = await deps.findGaps(url, cfg, db, (m) => say(`  ${m}`));
        const w = deps.writeGaps(r);
        const ranked = r.gaps.filter((g) => !g.thin);
        const top = ranked[0] ?? r.gaps[0];
        if (top) {
          res.gap = { label: top.cluster.label, who: top.cluster.who, score: top.score?.total ?? null, evidence: top.cluster.quoteIds.length, path: w.md, thin: top.thin };
          step({ step: "gaps", status: "done", message: `${ranked.length} ranked gap${ranked.length === 1 ? "" : "s"}${r.gaps.length > ranked.length ? ` (${r.gaps.length - ranked.length} thin)` : ""} from ${Object.keys(r.evidence).length} items; report saved to ${w.md}` });
        } else step({ step: "gaps", status: "done", message: `no gaps: ${r.note ?? "no evidence clustered"}; report saved to ${w.md}` });
      } catch (err) {
        step({ step: "gaps", status: "failed", message: `gap finder failed: ${(err as Error).message.split("\n")[0]}. Run \`getfound gaps ${url}\` later.` });
      }
    }
  }

  // 3. prompts
  const byTopic = deps.activePromptsByTopic(db);
  const missing = cfg.topics.filter((t) => !(byTopic[t.id] > 0));
  const total = () => Object.values(deps.activePromptsByTopic(db)).reduce((a, b) => a + b, 0);
  let promptsOk = true;
  if (!missing.length && !opts.force) {
    res.prompts = total();
    step({ step: "prompts", status: "skipped", message: `${res.prompts} prompts already cover every topic` });
  } else if (!deps.llmAvailable().ok) {
    promptsOk = total() > 0;
    res.prompts = total();
    step({ step: "prompts", status: "failed", message: "Skipped prompt generation (Claude not available); run `getfound prompts generate` when it is." });
  } else {
    try {
      const drafts = await deps.generatePrompts(cfg);
      const good = drafts.filter((d) => !deps.validatePrompt(d, cfg).some((i) => i.level === "error"));
      const r = deps.upsertPrompts(db, good);
      res.prompts = total();
      step({ step: "prompts", status: "done", message: `${r.added} prompts generated (${drafts.length - good.length} rejected by validation); ${res.prompts} active` });
    } catch (err) {
      promptsOk = total() > 0;
      res.prompts = total();
      step({ step: "prompts", status: "failed", message: `prompt generation failed: ${(err as Error).message.split("\n")[0]}. Run \`getfound prompts generate\` later.` });
    }
  }

  // 4. smoke run
  if (!promptsOk) {
    step({ step: "run", status: "skipped", message: "no prompts, so no smoke run" });
  } else if (deps.okRowsToday(db) > 0 && !opts.force) {
    step({ step: "run", status: "skipped", message: "answers already captured today; `getfound run` continues where it left off" });
    res.enginesAnswered = cfg.engines.slice();
  } else {
    let chrome = "";
    try {
      chrome = deps.findChrome();
    } catch (err) {
      step({ step: "run", status: "failed", message: `${(err as Error).message.split("\n")[0]} Measurement not started.` });
    }
    if (chrome) {
      if (opts.login) {
        say("Opening the GetFound Chrome profile with one tab per engine. Sign in to each, then come back here.");
        await deps.openLogin();
      }
      if (!deps.profileSignedIn()) {
        step({ step: "run", status: "failed", message: "No engine is signed in yet: run `getfound login`, sign in once, then `getfound run`. (or `getfound start <url> --login`)" });
        res.nextCommand = "getfound login";
      } else {
        say(`Smoke run: 3 prompts × ${cfg.engines.length} engines through Chrome (about ${Math.round((3 * cfg.engines.length * 30) / 60)} min). Leave the window alone.`);
        try {
          const out = await deps.run(db, cfg, (l) => say("  " + l));
          res.run = out;
          res.enginesAnswered = Object.entries(out.byEngine).filter(([, c]) => c.ok > 0).map(([e]) => e);
          res.enginesFailed = Object.entries(out.byEngine)
            .filter(([, c]) => c.ok === 0 && (c.blocked || c.selector_miss || c.error))
            .map(([engine, c]) => (c.blocked ? { engine, status: "blocked", fix: "getfound login" } : c.selector_miss ? { engine, status: "selector_miss", fix: `getfound doctor --engines ${engine}` } : { engine, status: "error", fix: `getfound run --engines ${engine} --debug` }));
          step({ step: "run", status: out.exitCode ? "failed" : "done", message: `${out.counts.ok} ok, ${out.counts.empty} empty, ${out.counts.blocked} blocked, ${out.counts.selector_miss} selector_miss, ${out.counts.error} error` });
        } catch (err) {
          step({ step: "run", status: "failed", message: `run failed: ${(err as Error).message.split("\n")[0]}` });
        }
      }
    }
  }

  if (res.nextCommand === "getfound run" && res.enginesAnswered.length) res.nextCommand = deps.scheduleHint;
  res.closing = renderClosing(res, today);
  return res;
}

export function renderClosing(r: StartResult, today: string): string {
  const L: string[] = ["", "── Your first hour ──"];
  if (r.stopped) {
    L.push(`Stopped at ${r.steps.at(-1)?.step}: ${r.steps.at(-1)?.message}`);
    L.push(`Next: ${r.nextCommand}`);
    return L.join("\n");
  }
  L.push(r.enginesAnswered.length ? `Engines that answered today: ${r.enginesAnswered.join(", ")}` : "Engines that answered today: none yet");
  for (const f of r.enginesFailed) L.push(`  ${f.engine}: ${f.status} → ${f.fix}`);
  if (r.topFixes.length) {
    L.push("Top site fixes (from the audit):");
    r.topFixes.forEach((f, i) => L.push(`  ${i + 1}. ${f.problem}${f.example ? ` — e.g. ${f.example}` : ""}\n     fix: ${f.fix}`));
  } else if (r.auditPath) L.push(`Site audit: no problems found (${r.auditPath})`);
  if (r.gap) {
    L.push(`Gap to start with (a hypothesis until five conversations or one post confirm it): "${r.gap.label}" — ${r.gap.who}${r.gap.thin ? " (thin evidence)" : ""}; ${r.gap.evidence} quotes, every one linked in ${r.gap.path}`);
    L.push(`  apply it as personas, topics and prompts: getfound gaps <url> --apply`);
  }
  L.push(`Prompts in the library: ${r.prompts}`);
  L.push(`Baseline date: ${r.baselineDate} (7 days of daily runs from ${today}; every number before then is provisional)`);
  L.push(`Next: ${r.nextCommand}`);
  return L.join("\n");
}
