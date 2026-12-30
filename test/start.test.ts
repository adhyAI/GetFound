import { describe, it, expect } from "vitest";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { ConfigSchema, type Config } from "../src/config/schema.js";
import { openMemoryDb } from "../src/db/db.js";
import { start, addDays, topFixes, type StartDeps } from "../src/start.js";
import { renderSchedule, quoteWin, quotePosix, xmlEscape } from "../src/schedule.js";
import type { AuditReport } from "../src/gtm/site-audit.js";
import { emptyCounts } from "../src/logs.js";

const cfg: Config = ConfigSchema.parse({ category: "pm software", brand: { name: "Acme", domains: ["acme.com"] }, topics: [{ id: "t1", name: "T1" }, { id: "t2", name: "T2" }], engines: ["chatgpt", "perplexity"] });

const audit = (issues: AuditReport["issues"] = [], notChecked: string[] = []): AuditReport =>
  ({ site: "https://acme.com", checked: "2026-12-29", issues, notChecked, good: [] }) as unknown as AuditReport;

const issue = (level: 1 | 2 | 3, problem: string, count = 1): AuditReport["issues"][number] => ({ level, levelName: "", problem, count, examples: [`https://acme.com/${problem}`], why: "", fix: `fix ${problem}` });

function fakeDeps(over: Partial<StartDeps> & { root?: string } = {}): StartDeps & { db: ReturnType<typeof openMemoryDb>; log: string[] } {
  const root = over.root ?? fs.mkdtempSync(path.join(os.tmpdir(), "gf-start-"));
  const db = openMemoryDb();
  let saved: Config | null = null;
  const prompts: Record<string, number> = {};
  const deps: StartDeps & { db: typeof db; log: string[] } = {
    db,
    log: [],
    root,
    today: () => "2026-12-29",
    configExists: () => saved !== null,
    loadConfig: () => saved!,
    saveConfig: (c) => ((saved = c), path.join(root, "getfound.config.yaml")),
    openDb: () => db,
    llmAvailable: () => ({ ok: true, via: "cli" }),
    proposeConfig: async () => ({ cfg, fetched: true }),
    audit: async () => audit([issue(3, "noindex", 4), issue(1, "robots-blocks-ai"), issue(2, "duplicate-titles", 9)]),
    renderAudit: () => "# audit",
    generatePrompts: async (c) => c.topics.flatMap((t) => [1, 2].map((i) => ({ text: `best tool ${t.id} ${i}?`, topicId: t.id, type: "discovery" as const, intent: "commercial" as const, tags: [] }))),
    validatePrompt: () => [],
    upsertPrompts: (_db, drafts) => {
      for (const d of drafts) prompts[d.topicId] = (prompts[d.topicId] ?? 0) + 1;
      return { added: drafts.length, existing: 0 };
    },
    activePromptsByTopic: () => ({ ...prompts }),
    okRowsToday: () => 0,
    findChrome: () => "C:/chrome.exe",
    profileSignedIn: () => true,
    openLogin: async () => {},
    run: async () => ({ ok: 4, failed: 0, counts: { ...emptyCounts(), ok: 4, empty: 2 }, byEngine: { chatgpt: { ...emptyCounts(), ok: 3 }, perplexity: { ...emptyCounts(), ok: 1, empty: 2 } }, exitCode: 0 }),
    scheduleHint: "getfound schedule --install",
    ...over,
  };
  return deps;
}

const statusOf = (r: Awaited<ReturnType<typeof start>>, step: string) => r.steps.find((s) => s.step === step)!;

describe("getfound start", () => {
  it("happy path: config, audit, prompts, smoke run, closing block with fixes and baseline date", async () => {
    const d = fakeDeps();
    const r = await start({ url: "acme.com", log: (l) => d.log.push(l) }, d);
    expect(r.steps.map((s) => s.status)).toEqual(["done", "done", "done", "done"]);
    expect(fs.existsSync(r.auditPath!)).toBe(true);
    expect(r.topFixes.map((f) => f.problem)).toEqual(["robots-blocks-ai", "duplicate-titles", "noindex"]);
    expect(r.prompts).toBe(4);
    expect(r.enginesAnswered).toEqual(["chatgpt", "perplexity"]);
    expect(r.baselineDate).toBe("2027-01-05");
    expect(r.nextCommand).toBe("getfound schedule --install");
    expect(r.closing).toContain("Baseline date: 2027-01-05");
    expect(r.closing).toContain("1. robots-blocks-ai");
    fs.rmSync(d.root, { recursive: true, force: true });
  });

  it("is idempotent: a second run skips every step", async () => {
    const d = fakeDeps();
    await start({ url: "https://acme.com" }, d);
    const d2 = { ...d, okRowsToday: () => 12 };
    const r = await start({ url: "https://acme.com" }, d2);
    expect(r.steps.map((s) => s.status)).toEqual(["skipped", "skipped", "skipped", "skipped"]);
    expect(r.topFixes.length).toBe(3); // read back from today's saved report
    const forced = await start({ url: "https://acme.com", force: true }, d2);
    expect(forced.steps.map((s) => s.status)).toEqual(["done", "done", "done", "done"]);
    fs.rmSync(d.root, { recursive: true, force: true });
  });

  it("stops when Claude is unavailable and there is no config", async () => {
    const d = fakeDeps({ llmAvailable: () => ({ ok: false, via: "none" }) });
    const r = await start({ url: "acme.com" }, d);
    expect(r.stopped).toBe(true);
    expect(r.steps).toHaveLength(1);
    expect(statusOf(r, "config").status).toBe("stopped");
    expect(r.closing).toContain("getfound init --brand");
  });

  it("site unreachable: config proposed from the domain, continues", async () => {
    const d = fakeDeps({ proposeConfig: async () => ({ cfg, fetched: false }) });
    const r = await start({ url: "acme.com" }, d);
    expect(statusOf(r, "config")).toMatchObject({ status: "done" });
    expect(statusOf(r, "config").message).toMatch(/domain name only/);
    expect(statusOf(r, "run").status).toBe("done");
  });

  it("audit failure is reported and the chain continues", async () => {
    const d = fakeDeps({ audit: async () => { throw new Error("ECONNRESET"); } });
    const r = await start({ url: "acme.com" }, d);
    expect(statusOf(r, "audit")).toMatchObject({ status: "failed" });
    expect(statusOf(r, "audit").message).toMatch(/ECONNRESET/);
    expect(statusOf(r, "run").status).toBe("done");
  });

  it("Claude gone after the config exists: prompts skipped and no smoke run", async () => {
    const d = fakeDeps();
    d.saveConfig(cfg);
    const r = await start({ url: "acme.com" }, { ...d, llmAvailable: () => ({ ok: false, via: "none" }) });
    expect(statusOf(r, "config").status).toBe("skipped");
    expect(statusOf(r, "prompts").status).toBe("failed");
    expect(statusOf(r, "run")).toMatchObject({ status: "skipped", message: "no prompts, so no smoke run" });
  });

  it("Chrome missing: measurement not started, everything else done", async () => {
    const d = fakeDeps({ findChrome: () => { throw new Error("Could not find Chrome/Chromium/Brave/Edge."); } });
    const r = await start({ url: "acme.com" }, d);
    expect(statusOf(r, "run").message).toMatch(/Could not find Chrome.*Measurement not started/);
    expect(r.nextCommand).toBe("getfound run");
  });

  it("no engine signed in: skips the smoke run, never opens Chrome, points to getfound login", async () => {
    let opened = false;
    const d = fakeDeps({ profileSignedIn: () => false, openLogin: async () => { opened = true; } });
    const r = await start({ url: "acme.com" }, d);
    expect(opened).toBe(false);
    expect(statusOf(r, "run").message).toMatch(/getfound login/);
    expect(r.nextCommand).toBe("getfound login");
    const r2 = await start({ url: "acme.com", login: true, force: true }, { ...d, profileSignedIn: () => true });
    expect(opened).toBe(true);
    expect(statusOf(r2, "run").status).toBe("done");
  });

  it("blocked and selector_miss engines get a fix command each in the closing block", async () => {
    const d = fakeDeps({ run: async () => ({ ok: 3, failed: 6, counts: { ...emptyCounts(), ok: 3, blocked: 3, selector_miss: 3 }, byEngine: { chatgpt: { ...emptyCounts(), ok: 3 }, perplexity: { ...emptyCounts(), blocked: 3 }, gemini: { ...emptyCounts(), selector_miss: 3 } }, exitCode: 2 }) });
    const r = await start({ url: "acme.com" }, d);
    expect(statusOf(r, "run").status).toBe("failed");
    expect(r.enginesAnswered).toEqual(["chatgpt"]);
    expect(r.enginesFailed).toEqual([
      { engine: "perplexity", status: "blocked", fix: "getfound login" },
      { engine: "gemini", status: "selector_miss", fix: "getfound doctor --engines gemini" },
    ]);
    expect(r.closing).toContain("perplexity: blocked → getfound login");
  });

  it("helpers", () => {
    expect(addDays("2026-12-29", 7)).toBe("2027-01-05");
    expect(topFixes(audit([issue(2, "b"), issue(1, "a")]), 1)).toEqual([{ problem: "a", fix: "fix a", example: "https://acme.com/a" }]);
  });
});

describe("schedule entries", () => {
  const spec = { hour: 6, cwd: `C:\\My Projects\\acme "quoted" ünïcode`, nodePath: "C:\\Program Files\\nodejs\\node.exe", cliPath: "C:\\Users\\me\\AppData\\Roaming\\npm\\node_modules\\getfound\\dist\\cli.js" };

  it("windows: schtasks args with escaped inner quotes, no shell", () => {
    const r = renderSchedule({ ...spec, platform: "win32" });
    expect(r.install.kind).toBe("exec");
    if (r.install.kind !== "exec") return;
    expect(r.install.cmd).toBe("schtasks");
    expect(r.install.args.slice(0, 8)).toEqual(["/Create", "/F", "/SC", "DAILY", "/ST", "06:00", "/TN", "GetFound daily run"]);
    const tr = r.install.args[9];
    expect(tr).toBe(`\\"C:\\Program Files\\nodejs\\node.exe\\" \\"${spec.cliPath}\\" daily --cwd \\"C:\\My Projects\\acme \\"quoted\\" ünïcode\\"`);
    expect(r.preview).toContain("schtasks /Create /F /SC DAILY /ST 06:00 /TN \"GetFound daily run\" /TR");
    expect(r.warnings.join(" ")).toMatch(/awake/);
  });

  it("posix: single-quote escaping in cron, xml escaping in plist", () => {
    const hostile = "/home/me/it's <here> & \"there\"";
    expect(quotePosix(hostile)).toBe(`'/home/me/it'\\''s <here> & "there"'`);
    expect(xmlEscape(hostile)).toBe("/home/me/it's &lt;here&gt; &amp; &quot;there&quot;");
    expect(quoteWin('a"b')).toBe('\\"a\\"b\\"');
    const cron = renderSchedule({ platform: "linux", hour: 6, cwd: hostile, nodePath: "/usr/bin/node", cliPath: "/opt/g/cli.js" });
    expect(cron.install.kind).toBe("crontab");
    if (cron.install.kind === "crontab") expect(cron.install.line).toBe(`0 6 * * * cd '/home/me/it'\\''s <here> & "there"' && '/usr/bin/node' '/opt/g/cli.js' daily --cwd '/home/me/it'\\''s <here> & "there"' # getfound-daily`);
    const mac = renderSchedule({ platform: "darwin", hour: 6, cwd: hostile, nodePath: "/usr/local/bin/node", cliPath: "/opt/g/cli.js" });
    expect(mac.install.kind).toBe("plist");
    if (mac.install.kind === "plist") {
      expect(mac.install.content).toContain("<string>/home/me/it's &lt;here&gt; &amp; &quot;there&quot;</string>");
      expect(mac.install.content).toContain("<key>Hour</key><integer>6</integer>");
      expect(mac.install.file).toMatch(/LaunchAgents[\\/]com\.getfound\.daily\.plist$/);
    }
  });
});

describe("getfound start --gaps", () => {
  const gapsResult = (gaps: unknown[], evidenceN = 6) =>
    ({ url: "https://acme.com", date: "2026-12-29", card: {}, seeds: {}, sources: [], evidence: Object.fromEntries(Array.from({ length: evidenceN }, (_, i) => [`e${i}`, {}])), gaps, fabricatedQuotes: 0, rejectedClusters: 0, offTopicClusters: 0, stored: null }) as never;
  const gap = (label: string, thin = false, total: number | null = 0.7) => ({ cluster: { label, who: "freelance designers", quoteIds: ["e0", "e1", "e2", "e3", "e4"] }, score: total === null ? null : { total }, thin });

  it("is off by default: no gaps step without --gaps", async () => {
    const d = fakeDeps({ findGaps: async () => gapsResult([gap("x")]) , writeGaps: () => ({ md: "gaps.md" }) });
    const r = await start({ url: "acme.com" }, d);
    expect(r.steps.map((s) => s.step)).toEqual(["config", "audit", "prompts", "run"]);
    expect(r.gap).toBeNull();
    expect(r.closing).not.toContain("Gap to start with");
  });

  it("--gaps: runs after the audit, picks the top ranked gap, labels it a hypothesis, points to --apply", async () => {
    const calls: string[] = [];
    const d = fakeDeps({ findGaps: async (u) => (calls.push(u), gapsResult([gap("thin one", true, null), gap("we spend hours re-writing proposals")])), writeGaps: () => ({ md: "gaps.md" }) });
    const r = await start({ url: "acme.com", gaps: true }, d);
    expect(calls).toEqual(["https://acme.com"]);
    expect(r.steps.map((s) => s.step)).toEqual(["config", "audit", "gaps", "prompts", "run"]);
    expect(statusOf(r, "gaps").status).toBe("done");
    expect(statusOf(r, "gaps").message).toContain("1 ranked gap (1 thin)");
    expect(r.gap?.label).toBe("we spend hours re-writing proposals");
    expect(r.gap?.thin).toBe(false);
    expect(r.closing).toContain("Gap to start with (a hypothesis until five conversations or one post confirm it)");
    expect(r.closing).toContain("getfound gaps <url> --apply");
  });

  it("--gaps: failure and a missing Claude never stop the chain", async () => {
    const d1 = fakeDeps({ findGaps: async () => { throw new Error("HN down\nstack"); }, writeGaps: () => ({ md: "gaps.md" }) });
    const r1 = await start({ url: "acme.com", gaps: true }, d1);
    expect(statusOf(r1, "gaps").status).toBe("failed");
    expect(statusOf(r1, "gaps").message).toContain("HN down. Run `getfound gaps https://acme.com` later.");
    expect(statusOf(r1, "prompts").status).toBe("done");
    expect(r1.gap).toBeNull();

    const d2 = fakeDeps({ llmAvailable: () => ({ ok: false, via: "" }), findGaps: async () => gapsResult([gap("x")]), writeGaps: () => ({ md: "gaps.md" }) });
    d2.saveConfig(cfg);
    const r2 = await start({ url: "acme.com", gaps: true }, d2);
    expect(statusOf(r2, "gaps").status).toBe("failed");
    expect(statusOf(r2, "gaps").message).toContain("Claude not available");
    expect(r2.stopped).toBe(false);
  });

  it("--gaps: a build without the gap finder skips the step honestly", async () => {
    const d = fakeDeps();
    const r = await start({ url: "acme.com", gaps: true }, d);
    expect(statusOf(r, "gaps")).toEqual({ step: "gaps", status: "skipped", message: "gap finder not available in this build" });
  });
});
