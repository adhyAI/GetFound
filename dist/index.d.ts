import { z } from 'zod';
import { DatabaseSync } from 'node:sqlite';

declare const ENGINE_IDS: readonly ["chatgpt", "perplexity", "gemini", "claude", "aimode", "aio"];
type EngineId = (typeof ENGINE_IDS)[number];
declare const PROMPT_TYPES: readonly ["discovery", "competitor", "validation", "accuracy", "sentiment", "market_perception"];
type PromptType = (typeof PROMPT_TYPES)[number];
declare const INTENTS: readonly ["commercial", "informational"];
type Intent = (typeof INTENTS)[number];
declare const CITATION_CATEGORIES: readonly ["owned", "competition", "social", "earned_media", "earned_institutions", "pr_wire", "other"];
type CitationCategory = (typeof CITATION_CATEGORIES)[number] | (string & {});
declare const BrandSchema: z.ZodObject<{
    name: z.ZodString;
    aliases: z.ZodDefault<z.ZodArray<z.ZodString, "many">>;
    domains: z.ZodDefault<z.ZodArray<z.ZodString, "many">>;
}, "strip", z.ZodTypeAny, {
    name: string;
    aliases: string[];
    domains: string[];
}, {
    name: string;
    aliases?: string[] | undefined;
    domains?: string[] | undefined;
}>;
declare const PersonaSchema: z.ZodObject<{
    id: z.ZodString;
    name: z.ZodString;
    /** Short description injected before the prompt, e.g. "I am a CTO at a 50-person fintech startup." Motivations and pain points matter most. */
    description: z.ZodString;
}, "strip", z.ZodTypeAny, {
    name: string;
    id: string;
    description: string;
}, {
    name: string;
    id: string;
    description: string;
}>;
declare const TopicSchema: z.ZodObject<{
    id: z.ZodString;
    name: z.ZodString;
    /** What you want AI to say about you in this topic (attributes). Used by the prompt generator. */
    attributes: z.ZodDefault<z.ZodArray<z.ZodString, "many">>;
}, "strip", z.ZodTypeAny, {
    name: string;
    id: string;
    attributes: string[];
}, {
    name: string;
    id: string;
    attributes?: string[] | undefined;
}>;
declare const CitationRuleSchema: z.ZodObject<{
    /** domain or domain/path prefix, e.g. "g2.com" or "medium.com/@yourbrand" */
    match: z.ZodString;
    category: z.ZodString;
}, "strip", z.ZodTypeAny, {
    match: string;
    category: string;
}, {
    match: string;
    category: string;
}>;
declare const ConfigSchema: z.ZodObject<{
    version: z.ZodDefault<z.ZodLiteral<1>>;
    category: z.ZodString;
    brand: z.ZodObject<{
        name: z.ZodString;
        aliases: z.ZodDefault<z.ZodArray<z.ZodString, "many">>;
        domains: z.ZodDefault<z.ZodArray<z.ZodString, "many">>;
    }, "strip", z.ZodTypeAny, {
        name: string;
        aliases: string[];
        domains: string[];
    }, {
        name: string;
        aliases?: string[] | undefined;
        domains?: string[] | undefined;
    }>;
    competitors: z.ZodDefault<z.ZodArray<z.ZodObject<{
        name: z.ZodString;
        aliases: z.ZodDefault<z.ZodArray<z.ZodString, "many">>;
        domains: z.ZodDefault<z.ZodArray<z.ZodString, "many">>;
    }, "strip", z.ZodTypeAny, {
        name: string;
        aliases: string[];
        domains: string[];
    }, {
        name: string;
        aliases?: string[] | undefined;
        domains?: string[] | undefined;
    }>, "many">>;
    /** Brands to exclude from every calculation (Profound's "blacklist"). */
    excludeBrands: z.ZodDefault<z.ZodArray<z.ZodString, "many">>;
    topics: z.ZodArray<z.ZodObject<{
        id: z.ZodString;
        name: z.ZodString;
        /** What you want AI to say about you in this topic (attributes). Used by the prompt generator. */
        attributes: z.ZodDefault<z.ZodArray<z.ZodString, "many">>;
    }, "strip", z.ZodTypeAny, {
        name: string;
        id: string;
        attributes: string[];
    }, {
        name: string;
        id: string;
        attributes?: string[] | undefined;
    }>, "many">;
    personas: z.ZodDefault<z.ZodArray<z.ZodObject<{
        id: z.ZodString;
        name: z.ZodString;
        /** Short description injected before the prompt, e.g. "I am a CTO at a 50-person fintech startup." Motivations and pain points matter most. */
        description: z.ZodString;
    }, "strip", z.ZodTypeAny, {
        name: string;
        id: string;
        description: string;
    }, {
        name: string;
        id: string;
        description: string;
    }>, "many">>;
    regions: z.ZodDefault<z.ZodArray<z.ZodString, "many">>;
    language: z.ZodDefault<z.ZodString>;
    engines: z.ZodDefault<z.ZodArray<z.ZodEnum<["chatgpt", "perplexity", "gemini", "claude", "aimode", "aio"]>, "many">>;
    citationRules: z.ZodDefault<z.ZodArray<z.ZodObject<{
        /** domain or domain/path prefix, e.g. "g2.com" or "medium.com/@yourbrand" */
        match: z.ZodString;
        category: z.ZodString;
    }, "strip", z.ZodTypeAny, {
        match: string;
        category: string;
    }, {
        match: string;
        category: string;
    }>, "many">>;
    llm: z.ZodDefault<z.ZodObject<{
        model: z.ZodDefault<z.ZodString>;
        fastModel: z.ZodDefault<z.ZodString>;
    }, "strip", z.ZodTypeAny, {
        model: string;
        fastModel: string;
    }, {
        model?: string | undefined;
        fastModel?: string | undefined;
    }>>;
    browser: z.ZodDefault<z.ZodObject<{
        /** Path to a Chrome/Chromium/Edge binary. Auto-detected if omitted. */
        executablePath: z.ZodOptional<z.ZodString>;
        /** Dedicated persistent profile directory. Defaults to ~/.getfound/chrome-profile */
        profileDir: z.ZodOptional<z.ZodString>;
        cdpPort: z.ZodDefault<z.ZodNumber>;
        headless: z.ZodDefault<z.ZodBoolean>;
        /** Seconds to wait for an answer to finish streaming. */
        answerTimeoutSec: z.ZodDefault<z.ZodNumber>;
    }, "strip", z.ZodTypeAny, {
        cdpPort: number;
        headless: boolean;
        answerTimeoutSec: number;
        executablePath?: string | undefined;
        profileDir?: string | undefined;
    }, {
        executablePath?: string | undefined;
        profileDir?: string | undefined;
        cdpPort?: number | undefined;
        headless?: boolean | undefined;
        answerTimeoutSec?: number | undefined;
    }>>;
}, "strip", z.ZodTypeAny, {
    category: string;
    version: 1;
    brand: {
        name: string;
        aliases: string[];
        domains: string[];
    };
    competitors: {
        name: string;
        aliases: string[];
        domains: string[];
    }[];
    excludeBrands: string[];
    topics: {
        name: string;
        id: string;
        attributes: string[];
    }[];
    personas: {
        name: string;
        id: string;
        description: string;
    }[];
    regions: string[];
    language: string;
    engines: ("chatgpt" | "perplexity" | "gemini" | "claude" | "aimode" | "aio")[];
    citationRules: {
        match: string;
        category: string;
    }[];
    llm: {
        model: string;
        fastModel: string;
    };
    browser: {
        cdpPort: number;
        headless: boolean;
        answerTimeoutSec: number;
        executablePath?: string | undefined;
        profileDir?: string | undefined;
    };
}, {
    category: string;
    brand: {
        name: string;
        aliases?: string[] | undefined;
        domains?: string[] | undefined;
    };
    topics: {
        name: string;
        id: string;
        attributes?: string[] | undefined;
    }[];
    version?: 1 | undefined;
    competitors?: {
        name: string;
        aliases?: string[] | undefined;
        domains?: string[] | undefined;
    }[] | undefined;
    excludeBrands?: string[] | undefined;
    personas?: {
        name: string;
        id: string;
        description: string;
    }[] | undefined;
    regions?: string[] | undefined;
    language?: string | undefined;
    engines?: ("chatgpt" | "perplexity" | "gemini" | "claude" | "aimode" | "aio")[] | undefined;
    citationRules?: {
        match: string;
        category: string;
    }[] | undefined;
    llm?: {
        model?: string | undefined;
        fastModel?: string | undefined;
    } | undefined;
    browser?: {
        executablePath?: string | undefined;
        profileDir?: string | undefined;
        cdpPort?: number | undefined;
        headless?: boolean | undefined;
        answerTimeoutSec?: number | undefined;
    } | undefined;
}>;
type Config = z.infer<typeof ConfigSchema>;
type Brand = z.infer<typeof BrandSchema>;
type Persona = z.infer<typeof PersonaSchema>;
type Topic = z.infer<typeof TopicSchema>;
/** All brands the user cares about (self first), with exclusions removed. */
declare function trackedBrands(cfg: Config): Brand[];

/**
 * The folder holding getfound.config.yaml. Resolution: GETFOUND_ROOT env (set this for Claude Desktop /
 * other MCP hosts that don't start the server in your project), else walk up from cwd.
 */
declare function projectRoot(cwd?: string): string;
declare function configPath(root?: string): string;
declare function dataDir(root?: string): string;
declare function loadConfig(root?: string): Config;
declare function saveConfig(cfg: Config, root?: string): string;
declare function configExists(root?: string): boolean;

type DB = DatabaseSync;
declare function openDb(root?: string): DB;
declare function openMemoryDb(): DB;
/** Today's date in America/New_York as YYYY-MM-DD (Profound counts days in Eastern Time). */
declare function todayET(d?: Date): string;
declare function daysAgoET(n: number): string;
/** Parse "30d" / "2w" / "YYYY-MM-DD" into a start date (ET). */
declare function sinceToDate(since: string | undefined, fallbackDays?: number): string;

interface PromptDraft {
    text: string;
    type: PromptType;
    intent: Intent;
    topicId: string;
    tags?: string[];
}
interface ValidationIssue {
    level: "error" | "warn";
    message: string;
}
/** Words that signal the user wants recommendations. Without one, discovery prompts often return no brands. */
declare const TRIGGER_WORDS: string[];
/**
 * Encodes Profound University's bar for each of the six prompt types.
 * Errors mean "this prompt will produce misleading data"; warnings are advice.
 */
declare function validatePrompt(p: PromptDraft, cfg: Config): ValidationIssue[];
/** Stable short id derived from text + topic so re-imports don't duplicate. */
declare function promptId(text: string, topicId: string): string;

interface GenerateOptions {
    perTopic: number;
    topicIds?: string[];
    types?: PromptType[];
}
declare function generatePrompts(cfg: Config, opts: GenerateOptions): Promise<PromptDraft[]>;

interface PromptRow {
    id: string;
    topic_id: string;
    text: string;
    type: PromptType;
    intent: Intent;
    tags: string[];
    active: boolean;
}
declare function upsertPrompts(db: DB, drafts: PromptDraft[]): {
    added: number;
    existing: number;
};
declare function listPrompts(db: DB, filter?: {
    topicId?: string;
    tag?: string;
    type?: string;
    activeOnly?: boolean;
}): PromptRow[];
declare function setPromptActive(db: DB, id: string, active: boolean): void;
/** CSV with header: topic,prompt,type,tags  (tags separated by ;) */
declare function parsePromptsCsv(csv: string, defaultType?: PromptType): PromptDraft[];

interface Mention {
    brand: string;
    position: number;
    index: number;
}
/**
 * Find tracked brands in an answer and order them by first appearance.
 * Matching: exact name or alias, word-bounded, case-insensitive. (Profound: string + fuzzy + LLM review;
 * we do string here and leave the LLM pass to `discoverBrands`.)
 */
declare function findMentions(answer: string, cfg: Config): Mention[];

interface Citation {
    url: string;
    domain: string;
    category: string;
    position: number;
}
declare function domainOf(url: string): string;
/**
 * Assign a citation category. Precedence: user rules → owned → competition → social → pr_wire →
 * institutions → earned_media (known publishers/review sites) → other.
 * Profound's categories: owned, competition, social, earned_media, earned_institutions, pr_wire, other, custom.
 */
declare function classifyCitation(url: string, cfg: Config): string;
declare function classifyAll(urls: string[], cfg: Config): Citation[];

interface AnalyzeOptions {
    /** Use Claude to find untracked brands and extract sentiment claims. Default true. */
    llm?: boolean;
}
/**
 * Turn a stored execution into mentions / citations / claims rows. Idempotent: wipes and
 * recomputes derived rows for the execution. Run again after config changes (`getfound reanalyze`).
 */
declare function analyzeExecution(db: DB, cfg: Config, executionId: number, opts?: AnalyzeOptions): Promise<void>;
declare function reanalyzeAll(db: DB, cfg: Config, opts?: AnalyzeOptions & {
    since?: string;
    onProgress?: (i: number, n: number) => void;
}): Promise<number>;

/**
 * Metric formulas, replicated from Profound's public documentation
 * (docs.tryprofound.com/cookbook/metrics/how-metrics-are-calculated):
 *
 *  - Every metric is computed PER ENGINE first, then averaged across engines with equal weight.
 *    Pooling runs across engines before dividing is explicitly "wrong".
 *  - Visibility   = runs mentioning your brand / runs mentioning ANY brand   (runs with no brand excluded)
 *  - Share of voice = mentions of your brand / mentions of all brands (each brand counts once per run)
 *  - Average position = sum of your positions / runs mentioning you; first brand = 1; averaged only over
 *    engines where you appeared.
 *  - Citation share = citations of your domains / all citations
 *  - Sentiment = 100 * positive claims / all claims (positive + negative = 100)
 */
interface RunFacts {
    engine: string;
    /** brands mentioned in this run, in order (position = index + 1) */
    brands: string[];
    /** citation categories per citation in this run */
    citationCategories: string[];
}
interface BrandMetrics {
    brand: string;
    visibility: number | null;
    shareOfVoice: number | null;
    avgPosition: number | null;
    runs: number;
}
declare function mean(xs: number[]): number | null;
declare function visibility(runs: RunFacts[], brand: string): number | null;
declare function shareOfVoice(runs: RunFacts[], brand: string): number | null;
declare function averagePosition(runs: RunFacts[], brand: string): number | null;
declare function citationShare(runs: RunFacts[], category?: string): number | null;
/** % of runs that include at least one citation of the given category (Profound "citation coverage"). */
declare function citationCoverage(runs: RunFacts[], category?: string): number | null;
declare function sentimentPositive(claims: {
    engine: string;
    polarity: string;
}[]): number | null;
declare function brandTable(runs: RunFacts[], brands: string[]): BrandMetrics[];
/** 1-based rank of `brand` by visibility among `brands`; null if the brand never appeared. */
declare function visibilityRank(runs: RunFacts[], brands: string[], brand: string): number | null;

interface RunFilter {
    from?: string;
    to?: string;
    topicId?: string;
    tag?: string;
    engine?: string;
    personaId?: string;
    region?: string;
    promptType?: string;
    intent?: string;
    promptId?: string;
}
interface RunRow extends RunFacts {
    executionId: number;
    promptId: string;
    topicId: string;
    promptType: string;
    intent: string;
    tags: string[];
    runDate: string;
    region: string;
    personaId: string;
    citations: {
        url: string;
        domain: string;
        category: string;
    }[];
}
/** Load runs with their mentions and citations, mapping topic/type/intent/tags from the CURRENT prompt library. */
declare function loadRuns(db: DB, f?: RunFilter): RunRow[];
declare function loadClaims(db: DB, f?: RunFilter): {
    engine: string;
    brand: string;
    polarity: string;
    theme: string;
    text: string;
    runDate: string;
}[];

interface EngineResult {
    answerText: string;
    /** Cited/linked URLs in order of appearance. */
    citations: string[];
    /** Search queries the engine exposed while answering (query fan-out), if visible. */
    fanouts: string[];
    model?: string;
    screenshotPath?: string;
    status: "ok" | "blocked" | "empty" | "error";
    error?: string;
}
interface EngineMeta {
    id: EngineId;
    name: string;
    url: string;
    /** Does the public UI expose fan-out queries? */
    showsFanouts: boolean;
}
declare const ENGINES: Record<EngineId, EngineMeta>;
interface RunJob {
    promptId: string;
    promptText: string;
    /** Final text sent to the engine (persona prefix applied). */
    sentText: string;
    engine: EngineId;
    region: string;
    personaId: string;
    runDate: string;
}

type Driver = "cdp" | "api" | "auto";
interface RunOptions {
    engines?: EngineId[];
    driver?: Driver;
    tag?: string;
    topicId?: string;
    limit?: number;
    /** Re-run even if today's execution exists. */
    force?: boolean;
    /** Skip the LLM analysis pass (faster, string-matching only). */
    llm?: boolean;
    date?: string;
    onEvent?: (e: RunEvent) => void;
}
type RunEvent = {
    type: "plan";
    total: number;
    skipped: number;
    byEngine: Record<string, number>;
} | {
    type: "start";
    job: RunJob;
    driver: string;
} | {
    type: "done";
    job: RunJob;
    result: EngineResult;
    ms: number;
} | {
    type: "engine-blocked";
    engine: EngineId;
    reason: string;
} | {
    type: "finish";
    ok: number;
    failed: number;
};
/** Build the execution matrix: prompts × engines × regions × (no-persona + personas). */
declare function planJobs(db: DB, cfg: Config, opts: RunOptions): {
    jobs: RunJob[];
    skipped: number;
};
declare function storeExecution(db: DB, job: RunJob, driver: string, r: EngineResult, ms: number): number;
/**
 * Execute the matrix. Engines run in parallel (one tab each); jobs within an engine run serially.
 * Idempotent per (prompt, engine, region, persona, ET-day). Resumable: re-running skips finished rows.
 */
declare function runAll(db: DB, cfg: Config, opts?: RunOptions): Promise<{
    ok: number;
    failed: number;
}>;
/** Manual ingest (Claude-in-Chrome path or pasted answers): store + analyze one answer. */
declare function ingestAnswer(db: DB, cfg: Config, args: {
    promptId: string;
    engine: EngineId;
    answerText: string;
    citations?: string[];
    fanouts?: string[];
    region?: string;
    personaId?: string;
    date?: string;
    driver?: string;
    llm?: boolean;
}): Promise<number>;

interface Headline {
    visibility: number | null;
    shareOfVoice: number | null;
    avgPosition: number | null;
    citationShare: number | null;
    citationCoverage: number | null;
    sentimentPositive: number | null;
    rank: number | null;
    runs: number;
    runsWithBrands: number;
}
interface TopicRow {
    topicId: string;
    name: string;
    visibility: number | null;
    rank: number | null;
    leader: string | null;
    runs: number;
    prompts: number;
}
interface EngineRow {
    engine: string;
    visibility: number | null;
    shareOfVoice: number | null;
    avgPosition: number | null;
    citationShare: number | null;
    runs: number;
}
interface CitationRow {
    domain: string;
    category: string;
    count: number;
    share: number;
}
interface Summary {
    brand: string;
    period: {
        from: string;
        to: string;
    };
    previous: {
        from: string;
        to: string;
    };
    headline: Headline;
    previousHeadline: Headline;
    dailyVisibility: {
        date: string;
        value: number | null;
    }[];
    topics: TopicRow[];
    engines: EngineRow[];
    competitors: BrandMetrics[];
    citationsByCategory: {
        category: string;
        count: number;
        share: number;
    }[];
    topDomains: CitationRow[];
    topCompetitorPages: {
        url: string;
        count: number;
    }[];
    unmapped: {
        name: string;
        seen: number;
    }[];
    sentimentThemes: {
        theme: string;
        positive: number;
        negative: number;
    }[];
    promptCount: number;
    filter: RunFilter;
}
declare function buildSummary(db: DB, cfg: Config, filter?: RunFilter): Summary;
/** Per-prompt breakdown, used by drill-downs and diagnose. */
declare function promptBreakdown(db: DB, cfg: Config, filter: RunFilter): {
    promptId: string;
    text: string;
    topicId: string;
    type: string;
    visibility: number | null;
    runs: number;
    brandsSeen: string[];
}[];

declare const pct: (v: number | null | undefined, digits?: number) => string;
declare const num: (v: number | null | undefined, digits?: number) => string;
declare function sparkline(values: (number | null)[]): string;
declare function renderDashboard(s: Summary): string;

declare function renderMarkdown(s: Summary): string;

/**
 * Profound University's six-question drop diagnosis:
 * 1 which platforms moved · 2 which topics fell furthest · 3 which prompts inside them changed ·
 * 4 what changed in citations · 5 one platform or all · 6 root cause → one of four actions
 * (create owned content / improve existing / pursue earned media / accept structural limit).
 */
interface Diagnosis {
    window: {
        from: string;
        to: string;
    };
    baseline: {
        from: string;
        to: string;
    };
    overall: {
        now: number | null;
        before: number | null;
        delta: number | null;
        normalDailyMove: number | null;
        significant: boolean;
    };
    engines: {
        engine: string;
        now: number | null;
        before: number | null;
        delta: number | null;
    }[];
    topics: {
        topicId: string;
        name: string;
        now: number | null;
        before: number | null;
        delta: number | null;
    }[];
    prompts: {
        promptId: string;
        text: string;
        topicId: string;
        now: number | null;
        before: number | null;
        delta: number | null;
        enginesMoved: string[];
    }[];
    citations: {
        domain: string;
        category: string;
        before: number;
        now: number;
        delta: number;
    }[];
    ownedCitationShare: {
        now: number | null;
        before: number | null;
    };
    scope: "one-engine" | "several-engines" | "all-engines" | "none";
    text: string;
}
declare function diagnose(db: DB, cfg: Config, opts?: {
    since?: string;
    windowDays?: number;
}): Diagnosis;
declare function renderDiagnosis(d: Diagnosis, cfg: Config): string;

/**
 * SAGE "Generate" step: turn the data into a weekly brief another team could execute.
 * Owner map and the four actions come from Profound University ("Making the AEO loop repeatable").
 */
declare function recommend(db: DB, cfg: Config, opts?: {
    since?: string;
    write?: boolean;
}): Promise<{
    markdown: string;
    path?: string;
}>;

/** Fetch a page's readable text (homepage + a few linked pages) without a browser. */
declare function fetchSiteText(url: string, maxPages?: number): Promise<{
    url: string;
    text: string;
}[]>;
/** Ask Claude to propose the whole config from the site (Profound: category → topics → attributes → competitors). */
declare function proposeConfig(url: string, model: string, hints?: {
    brandName?: string;
    competitors?: string[];
}): Promise<Config>;
declare function minimalConfig(brandName: string, domain: string, category: string): Config;

interface LlmOptions {
    model: string;
    system?: string;
    maxTokens?: number;
    /** If true, the response is parsed as JSON (fences stripped). */
    json?: boolean;
}
/**
 * Minimal Claude client. Uses ANTHROPIC_API_KEY when present; otherwise shells out to the
 * `claude` CLI (`claude -p`) that Claude Code users already have, so no extra key is needed.
 */
declare function askClaude(prompt: string, opts: LlmOptions): Promise<string>;
declare function askClaudeJson<T>(prompt: string, opts: LlmOptions): Promise<T>;
declare function llmAvailable(): {
    ok: boolean;
    via: "api" | "cli" | "none";
};

export { type Brand, type BrandMetrics, BrandSchema, CITATION_CATEGORIES, type CitationCategory, CitationRuleSchema, type Config, ConfigSchema, type DB, type Diagnosis, type Driver, ENGINES, ENGINE_IDS, type EngineId, type EngineMeta, type EngineResult, INTENTS, type Intent, PROMPT_TYPES, type Persona, PersonaSchema, type PromptDraft, type PromptRow, type PromptType, type RunEvent, type RunFacts, type RunFilter, type RunJob, type RunOptions, type RunRow, type Summary, TRIGGER_WORDS, type Topic, TopicSchema, type ValidationIssue, analyzeExecution, askClaude, askClaudeJson, averagePosition, brandTable, buildSummary, citationCoverage, citationShare, classifyAll, classifyCitation, configExists, configPath, dataDir, daysAgoET, diagnose, domainOf, fetchSiteText, findMentions, generatePrompts, ingestAnswer, listPrompts, llmAvailable, loadClaims, loadConfig, loadRuns, mean, minimalConfig, num, openDb, openMemoryDb, parsePromptsCsv, pct, planJobs, projectRoot, promptBreakdown, promptId, proposeConfig, reanalyzeAll, recommend, renderDashboard, renderDiagnosis, renderMarkdown, runAll, saveConfig, sentimentPositive, setPromptActive, shareOfVoice, sinceToDate, sparkline, storeExecution, todayET, trackedBrands, upsertPrompts, validatePrompt, visibility, visibilityRank };
