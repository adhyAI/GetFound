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
/** One reader the editorial desk writes for (a "lens"): a site, a named reader and the question that reader owns. */
declare const LensSchema: z.ZodObject<{
    id: z.ZodString;
    /** Site or section the article is published on, e.g. "blog.acme.com" or "acme.com/guides". */
    site: z.ZodDefault<z.ZodString>;
    /** The reader in one line, e.g. "Owner paying the bill". */
    reader: z.ZodString;
    /** The one question this lens owns, e.g. "What does it cost and when does it pay back?" */
    question: z.ZodString;
    /** What the reader leaves with, e.g. "A formula with their own numbers". */
    give: z.ZodDefault<z.ZodString>;
}, "strip", z.ZodTypeAny, {
    id: string;
    site: string;
    reader: string;
    question: string;
    give: string;
}, {
    id: string;
    reader: string;
    question: string;
    site?: string | undefined;
    give?: string | undefined;
}>;
/** Go-to-market settings used by the gtm-* skills. All optional; defaults suit a founder promoting their own product. */
declare const GtmSchema: z.ZodObject<{
    /** owner = your own product; client/affiliate/partner = you promote someone else's and must disclose it. */
    relationship: z.ZodDefault<z.ZodEnum<["owner", "client", "affiliate", "partner", "none"]>>;
    /** Exact disclosure sentence every piece uses when relationship is not owner. */
    disclosure: z.ZodDefault<z.ZodString>;
    /** Countries the readers are in; publish-check looks up their rules (US, DE, ...). */
    markets: z.ZodDefault<z.ZodArray<z.ZodString, "many">>;
    channels: z.ZodDefault<z.ZodObject<{
        main: z.ZodDefault<z.ZodString>;
        support: z.ZodDefault<z.ZodString>;
        library: z.ZodDefault<z.ZodString>;
    }, "strip", z.ZodTypeAny, {
        main: string;
        support: string;
        library: string;
    }, {
        main?: string | undefined;
        support?: string | undefined;
        library?: string | undefined;
    }>>;
    tracking: z.ZodDefault<z.ZodObject<{
        /** Sub-id parameter on partner links (PartnerStack: sid1). */
        affiliateParam: z.ZodDefault<z.ZodString>;
        /** Partner/referral link the tracked page link forwards to, if any. */
        affiliateUrl: z.ZodDefault<z.ZodString>;
        /** Name of the signup key event in analytics. */
        signupEvent: z.ZodDefault<z.ZodString>;
    }, "strip", z.ZodTypeAny, {
        affiliateParam: string;
        affiliateUrl: string;
        signupEvent: string;
    }, {
        affiliateParam?: string | undefined;
        affiliateUrl?: string | undefined;
        signupEvent?: string | undefined;
    }>>;
    /** Readers the editorial desk writes for. Default: the brand site and the first persona. */
    lenses: z.ZodDefault<z.ZodArray<z.ZodObject<{
        id: z.ZodString;
        /** Site or section the article is published on, e.g. "blog.acme.com" or "acme.com/guides". */
        site: z.ZodDefault<z.ZodString>;
        /** The reader in one line, e.g. "Owner paying the bill". */
        reader: z.ZodString;
        /** The one question this lens owns, e.g. "What does it cost and when does it pay back?" */
        question: z.ZodString;
        /** What the reader leaves with, e.g. "A formula with their own numbers". */
        give: z.ZodDefault<z.ZodString>;
    }, "strip", z.ZodTypeAny, {
        id: string;
        site: string;
        reader: string;
        question: string;
        give: string;
    }, {
        id: string;
        reader: string;
        question: string;
        site?: string | undefined;
        give?: string | undefined;
    }>, "many">>;
    /** Paths to voice cards (Markdown) for idea-to-post. */
    voiceCards: z.ZodDefault<z.ZodArray<z.ZodString, "many">>;
    /** The brand's recurring video/story structure, if it has one (see gtm-scene-finder). */
    signatureFormat: z.ZodDefault<z.ZodString>;
    publishing: z.ZodDefault<z.ZodObject<{
        repo: z.ZodDefault<z.ZodString>;
        cms: z.ZodDefault<z.ZodString>;
        branchPrefix: z.ZodDefault<z.ZodString>;
    }, "strip", z.ZodTypeAny, {
        repo: string;
        cms: string;
        branchPrefix: string;
    }, {
        repo?: string | undefined;
        cms?: string | undefined;
        branchPrefix?: string | undefined;
    }>>;
    /** Words the brand never uses, from creative-strategy's brand card. */
    neverSay: z.ZodDefault<z.ZodArray<z.ZodString, "many">>;
}, "strip", z.ZodTypeAny, {
    relationship: "owner" | "client" | "affiliate" | "partner" | "none";
    disclosure: string;
    markets: string[];
    channels: {
        main: string;
        support: string;
        library: string;
    };
    tracking: {
        affiliateParam: string;
        affiliateUrl: string;
        signupEvent: string;
    };
    lenses: {
        id: string;
        site: string;
        reader: string;
        question: string;
        give: string;
    }[];
    voiceCards: string[];
    signatureFormat: string;
    publishing: {
        repo: string;
        cms: string;
        branchPrefix: string;
    };
    neverSay: string[];
}, {
    relationship?: "owner" | "client" | "affiliate" | "partner" | "none" | undefined;
    disclosure?: string | undefined;
    markets?: string[] | undefined;
    channels?: {
        main?: string | undefined;
        support?: string | undefined;
        library?: string | undefined;
    } | undefined;
    tracking?: {
        affiliateParam?: string | undefined;
        affiliateUrl?: string | undefined;
        signupEvent?: string | undefined;
    } | undefined;
    lenses?: {
        id: string;
        reader: string;
        question: string;
        site?: string | undefined;
        give?: string | undefined;
    }[] | undefined;
    voiceCards?: string[] | undefined;
    signatureFormat?: string | undefined;
    publishing?: {
        repo?: string | undefined;
        cms?: string | undefined;
        branchPrefix?: string | undefined;
    } | undefined;
    neverSay?: string[] | undefined;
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
    gtm: z.ZodDefault<z.ZodObject<{
        /** owner = your own product; client/affiliate/partner = you promote someone else's and must disclose it. */
        relationship: z.ZodDefault<z.ZodEnum<["owner", "client", "affiliate", "partner", "none"]>>;
        /** Exact disclosure sentence every piece uses when relationship is not owner. */
        disclosure: z.ZodDefault<z.ZodString>;
        /** Countries the readers are in; publish-check looks up their rules (US, DE, ...). */
        markets: z.ZodDefault<z.ZodArray<z.ZodString, "many">>;
        channels: z.ZodDefault<z.ZodObject<{
            main: z.ZodDefault<z.ZodString>;
            support: z.ZodDefault<z.ZodString>;
            library: z.ZodDefault<z.ZodString>;
        }, "strip", z.ZodTypeAny, {
            main: string;
            support: string;
            library: string;
        }, {
            main?: string | undefined;
            support?: string | undefined;
            library?: string | undefined;
        }>>;
        tracking: z.ZodDefault<z.ZodObject<{
            /** Sub-id parameter on partner links (PartnerStack: sid1). */
            affiliateParam: z.ZodDefault<z.ZodString>;
            /** Partner/referral link the tracked page link forwards to, if any. */
            affiliateUrl: z.ZodDefault<z.ZodString>;
            /** Name of the signup key event in analytics. */
            signupEvent: z.ZodDefault<z.ZodString>;
        }, "strip", z.ZodTypeAny, {
            affiliateParam: string;
            affiliateUrl: string;
            signupEvent: string;
        }, {
            affiliateParam?: string | undefined;
            affiliateUrl?: string | undefined;
            signupEvent?: string | undefined;
        }>>;
        /** Readers the editorial desk writes for. Default: the brand site and the first persona. */
        lenses: z.ZodDefault<z.ZodArray<z.ZodObject<{
            id: z.ZodString;
            /** Site or section the article is published on, e.g. "blog.acme.com" or "acme.com/guides". */
            site: z.ZodDefault<z.ZodString>;
            /** The reader in one line, e.g. "Owner paying the bill". */
            reader: z.ZodString;
            /** The one question this lens owns, e.g. "What does it cost and when does it pay back?" */
            question: z.ZodString;
            /** What the reader leaves with, e.g. "A formula with their own numbers". */
            give: z.ZodDefault<z.ZodString>;
        }, "strip", z.ZodTypeAny, {
            id: string;
            site: string;
            reader: string;
            question: string;
            give: string;
        }, {
            id: string;
            reader: string;
            question: string;
            site?: string | undefined;
            give?: string | undefined;
        }>, "many">>;
        /** Paths to voice cards (Markdown) for idea-to-post. */
        voiceCards: z.ZodDefault<z.ZodArray<z.ZodString, "many">>;
        /** The brand's recurring video/story structure, if it has one (see gtm-scene-finder). */
        signatureFormat: z.ZodDefault<z.ZodString>;
        publishing: z.ZodDefault<z.ZodObject<{
            repo: z.ZodDefault<z.ZodString>;
            cms: z.ZodDefault<z.ZodString>;
            branchPrefix: z.ZodDefault<z.ZodString>;
        }, "strip", z.ZodTypeAny, {
            repo: string;
            cms: string;
            branchPrefix: string;
        }, {
            repo?: string | undefined;
            cms?: string | undefined;
            branchPrefix?: string | undefined;
        }>>;
        /** Words the brand never uses, from creative-strategy's brand card. */
        neverSay: z.ZodDefault<z.ZodArray<z.ZodString, "many">>;
    }, "strip", z.ZodTypeAny, {
        relationship: "owner" | "client" | "affiliate" | "partner" | "none";
        disclosure: string;
        markets: string[];
        channels: {
            main: string;
            support: string;
            library: string;
        };
        tracking: {
            affiliateParam: string;
            affiliateUrl: string;
            signupEvent: string;
        };
        lenses: {
            id: string;
            site: string;
            reader: string;
            question: string;
            give: string;
        }[];
        voiceCards: string[];
        signatureFormat: string;
        publishing: {
            repo: string;
            cms: string;
            branchPrefix: string;
        };
        neverSay: string[];
    }, {
        relationship?: "owner" | "client" | "affiliate" | "partner" | "none" | undefined;
        disclosure?: string | undefined;
        markets?: string[] | undefined;
        channels?: {
            main?: string | undefined;
            support?: string | undefined;
            library?: string | undefined;
        } | undefined;
        tracking?: {
            affiliateParam?: string | undefined;
            affiliateUrl?: string | undefined;
            signupEvent?: string | undefined;
        } | undefined;
        lenses?: {
            id: string;
            reader: string;
            question: string;
            site?: string | undefined;
            give?: string | undefined;
        }[] | undefined;
        voiceCards?: string[] | undefined;
        signatureFormat?: string | undefined;
        publishing?: {
            repo?: string | undefined;
            cms?: string | undefined;
            branchPrefix?: string | undefined;
        } | undefined;
        neverSay?: string[] | undefined;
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
    gtm: {
        relationship: "owner" | "client" | "affiliate" | "partner" | "none";
        disclosure: string;
        markets: string[];
        channels: {
            main: string;
            support: string;
            library: string;
        };
        tracking: {
            affiliateParam: string;
            affiliateUrl: string;
            signupEvent: string;
        };
        lenses: {
            id: string;
            site: string;
            reader: string;
            question: string;
            give: string;
        }[];
        voiceCards: string[];
        signatureFormat: string;
        publishing: {
            repo: string;
            cms: string;
            branchPrefix: string;
        };
        neverSay: string[];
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
    gtm?: {
        relationship?: "owner" | "client" | "affiliate" | "partner" | "none" | undefined;
        disclosure?: string | undefined;
        markets?: string[] | undefined;
        channels?: {
            main?: string | undefined;
            support?: string | undefined;
            library?: string | undefined;
        } | undefined;
        tracking?: {
            affiliateParam?: string | undefined;
            affiliateUrl?: string | undefined;
            signupEvent?: string | undefined;
        } | undefined;
        lenses?: {
            id: string;
            reader: string;
            question: string;
            site?: string | undefined;
            give?: string | undefined;
        }[] | undefined;
        voiceCards?: string[] | undefined;
        signatureFormat?: string | undefined;
        publishing?: {
            repo?: string | undefined;
            cms?: string | undefined;
            branchPrefix?: string | undefined;
        } | undefined;
        neverSay?: string[] | undefined;
    } | undefined;
}>;
type Config = z.infer<typeof ConfigSchema>;
type Gtm = z.infer<typeof GtmSchema>;
type Lens = z.infer<typeof LensSchema>;
/** Editorial-desk lenses, falling back to one lens per persona (or the brand itself). */
declare function lensesOf(cfg: Config): Lens[];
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

/**
 * Dependency-free HTML inspection for the site audit and page check.
 * It is a tag tokenizer, not a browser: good enough for titles, headings, links,
 * word counts and JSON-LD; `--render` in the CLI gets the rendered DOM from Chrome instead.
 */
interface Heading {
    level: number;
    text: string;
    /** Text between this heading and the next one. */
    body: string;
}
interface PageInfo {
    title: string;
    description: string;
    canonical: string;
    robotsMeta: string;
    h1: number;
    h2: number;
    headings: Heading[];
    tables: number;
    images: number;
    imagesWithoutAlt: number;
    links: {
        href: string;
        text: string;
        internal: boolean;
    }[];
    jsonLdTypes: string[];
    invalidJsonLd: boolean;
    dated: boolean;
    author: boolean;
    /** Main text with scripts, styles, nav, header and footer removed. */
    text: string;
    words: number;
}
declare function parsePage(html: string, baseUrl?: string): PageInfo;
/** Minimal robots.txt reader: longest-match Allow/Disallow for the best-matching user-agent group. */
declare class Robots {
    private groups;
    constructor(text: string);
    canFetch(agent: string, path: string): boolean;
}
interface Fetched {
    status: number;
    url: string;
    redirected: boolean;
    xRobots: string;
    body: string;
    error?: string;
}
type Fetcher = (url: string) => Promise<Fetched>;
declare const httpFetcher: Fetcher;

/**
 * Site audit: what stops buyers, search engines and AI crawlers from finding, reading and
 * trusting a site. Reads robots.txt and the sitemap, checks the status and canonical of every
 * sitemap URL, reads a sample in depth, and ranks problems in the order that matters
 * (reachable → one address → indexed → readable → distinct → useful → convincing).
 * It changes nothing on the site.
 */

interface AuditOptions {
    /** Pages to read in depth (default 60). */
    max?: number;
    /** Sitemap URLs to status-check (default 1000). */
    maxAll?: number;
    fetcher?: Fetcher;
    /** Fetcher for the in-depth sample only (e.g. rendered through Chrome); robots, sitemaps and status checks use `fetcher`. */
    deepFetcher?: Fetcher;
    onProgress?: (msg: string) => void;
}
interface Tally {
    n: number;
    examples: string[];
}
interface AuditIssue {
    level: 1 | 2 | 3 | 4 | 5 | 6 | 7;
    levelName: string;
    problem: string;
    count: number;
    examples: string[];
    why: string;
    fix: string;
}
interface AuditReport {
    site: string;
    checked: string;
    robotsStatus: number;
    robotsBlocksAiCrawlers: string[];
    sitemapsDeclared: string[];
    sitemapFound: boolean;
    sitemapUrls: number;
    hostMismatch: {
        sitemap: number;
        canonical: Tally;
    };
    sections: Record<string, number>;
    newest: string | null;
    oldest: string | null;
    distinctDates: number;
    wholeSitemap: {
        checked: number;
        notOk: Tally;
        canonicalIsHome: Tally;
        canonicalOtherPage: Tally;
    };
    sampled: number;
    problems: Record<string, Tally>;
    duplicates: {
        title: Dup[];
        description: Dup[];
        opening: Dup[];
    };
    answerReady: {
        withTable: Tally;
        dated: Tally;
        withAuthor: Tally;
        withImages: Tally;
    };
    schema: Record<string, number>;
    homepage: {
        title: string;
        description: string;
        h1: string[];
        text: string;
    };
    sample: {
        path: string;
        status: number;
        words: number;
        h1: number;
        internalLinks: number;
        outboundLinks: number;
        title: string;
    }[];
    issues: AuditIssue[];
    good: string[];
    notChecked: string[];
}
interface Dup {
    value: string;
    n: number;
    examples: string[];
}
declare function siteAudit(siteUrl: string, opts?: AuditOptions): Promise<AuditReport>;
declare function renderAudit(r: AuditReport): string;

/**
 * Page check: could an AI crawler fetch this page, would it be chosen, and can an answer be
 * lifted from it? Three gates, in order. Whether the page beats the pages engines cite today
 * is a person's call; this reports the mechanical part.
 */

interface PageCheckResult {
    url: string;
    status: number;
    local: boolean;
    fetched: string[];
    chosen: {
        title: string;
        description: string;
        outboundSources: number;
        dated: boolean;
        notes: string[];
    };
    lifted: string[];
    words: number;
    headings: number;
    tables: number;
    ok: boolean;
}
declare function checkHtml(html: string, url?: string): {
    info: PageInfo;
    fetched: string[];
    lifted: string[];
    chosenNotes: string[];
};
declare function pageCheck(url: string, fetcher?: Fetcher): Promise<PageCheckResult>;
declare function renderPageCheck(r: PageCheckResult): string;

interface QuestionInput {
    question: string;
    fit: number;
    proof: number;
    win: number;
    demand?: number | null;
    buyer?: string;
    stage?: string;
    source?: string;
    page?: string;
    format?: string;
    [k: string]: unknown;
}
interface RankedQuestion extends QuestionInput {
    rank: number;
    score: number;
    verdict: "write" | "skip";
    why: string;
}
declare function rankQuestions(rows: QuestionInput[]): RankedQuestion[];
declare function parseQuestionsCsv(text: string): QuestionInput[];
declare function renderRanking(rows: RankedQuestion[]): string;

type PerfBucket = "Falling: refresh" | "Close: improve first" | "Seen but not clicked: fix the title or offer" | "Relevant but weak: add proof and links" | "Working: leave alone" | "Too early to judge";
interface PerfRow {
    key: string;
    clicks: number;
    impressions: number;
    position: number;
    impressionsBefore: number;
    clicksBefore: number;
}
interface PerfReport {
    totals: {
        clicks: number;
        impressions: number;
        clicksBefore?: number;
        impressionsBefore?: number;
    };
    buckets: Record<PerfBucket, PerfRow[]>;
    min: number;
}
declare function parseSearchConsoleCsv(text: string): Map<string, {
    clicks: number;
    impressions: number;
    position: number;
}>;
declare function searchPerformance(nowCsv: string, beforeCsv?: string, min?: number): PerfReport;
declare function renderPerformance(r: PerfReport): string;

/**
 * Plan and read simple A/B tests (two proportions). No dependencies.
 * size: people needed per version at 95% confidence and 80% power.
 * read: two-sided z-test on conversion rates with a 95% interval on the difference.
 */
declare function abSize(base: number, target: number): number;
interface AbReadResult {
    rateA: number;
    rateB: number;
    diff: number;
    low: number;
    high: number;
    p: number;
    verdict: "hint_only" | "proven" | "not_proven";
    ahead: "A" | "B" | null;
    text: string;
}
declare function abRead(nA: number, convA: number, nB: number, convB: number): AbReadResult;

/**
 * Mechanical checks on a Markdown article before a human reviews it. It cannot tell whether a
 * fact is true; it catches missing front matter, a slow opening, empty table cells, vague link
 * text, numbers without sources, undisclosed referral links, filler wording and placeholders.
 */
interface ArticleCheck {
    fix: string[];
    look: string[];
    words: number;
    sources: number;
    ownLinks: number;
    pictures: number;
    table: boolean;
    ready: boolean;
    frontMatter: Record<string, string>;
}
declare function checkArticle(markdown: string, site?: string): ArticleCheck;
declare function renderArticleCheck(r: ArticleCheck): string;

/**
 * Growth log and editorial desk, stored in the project's SQLite file.
 * The log is the shared memory of every GTM skill: one row per product decision, published
 * piece, test, question, article, visibility reading, link ask, event or lesson.
 * The desk is the queue of articles waiting for the owner: writers never approve their own work.
 */

declare const LOG_TABS: {
    readonly products: readonly ["product", "constraint", "customers", "deal", "next_step"];
    readonly content: readonly ["date", "piece", "channel", "tracking_code", "link", "views", "clicks", "signups", "note"];
    readonly tests: readonly ["bet", "version_a", "version_b", "n_a", "conv_a", "n_b", "conv_b", "verdict", "lesson"];
    readonly questions: readonly ["question", "buyer", "stage", "source", "demand", "fit", "proof", "win", "page", "format"];
    readonly articles: readonly ["url", "question", "published", "updated", "impressions", "clicks", "position", "signups"];
    readonly visibility: readonly ["date", "engine", "answers", "named", "cited", "note"];
    readonly links: readonly ["target", "contact", "asked", "result", "link_type", "visitors"];
    readonly events: readonly ["event", "date", "place", "cost", "score", "role", "result"];
    readonly lessons: readonly ["kind", "text", "audience", "channel", "evidence"];
};
type LogTab = keyof typeof LOG_TABS;
interface LogRow {
    id: number;
    tab: LogTab;
    data: Record<string, unknown>;
    created_at: string;
}
declare function addLog(db: DB, tab: LogTab, data: Record<string, unknown>): number;
declare function listLog(db: DB, tab?: LogTab, opts?: {
    since?: string;
    limit?: number;
    where?: Record<string, unknown>;
}): LogRow[];
declare function lessons(db: DB, kind?: string): LogRow[];
declare function renderLogRows(rows: LogRow[]): string;
declare const DESK_STATUSES: readonly ["review", "approved", "changes", "dropped", "published"];
type DeskStatus = (typeof DESK_STATUSES)[number];
interface DeskArticle {
    id: string;
    status: DeskStatus;
    title: string;
    reader: string;
    note: string;
    url: string;
    data: Record<string, unknown>;
    updated_at: string;
}
declare function deskQueue(db: DB, article: Record<string, unknown>): string;
/** A writer's revision: replaces the text and returns the article to review (never to approved). */
declare function deskUpdate(db: DB, id: string, article: Record<string, unknown>): void;
declare function deskGet(db: DB, id: string): DeskArticle | null;
declare function deskList(db: DB, status?: DeskStatus): Omit<DeskArticle, "data">[];
/**
 * Change an article's status. `approved` is the owner's decision alone: it is refused unless
 * `owner` is true, which only the CLI sets (a person at the keyboard), never the MCP tools.
 */
declare function deskSetStatus(db: DB, id: string, status: DeskStatus, opts?: {
    note?: string;
    url?: string;
    owner?: boolean;
}): void;
/** The owner's approval, from the CLI only. */
declare function deskApprove(db: DB, id: string, note?: string): void;
declare function renderDesk(rows: Omit<DeskArticle, "data">[]): string;

/**
 * Tracked links: every published version gets its own code so a signup can be traced back to
 * the angle, format and version that earned it.
 *   utm_campaign = <product>-<yyyy>-<mm>
 *   utm_content  = <angle>-<format>-<version>-<mmdd>
 * The same code goes on the partner/affiliate link as a sub-id (PartnerStack: sid1).
 */
interface LinkSpec {
    pageUrl: string;
    product: string;
    angle: string;
    format: string;
    version: string;
    source: string;
    medium?: string;
    date?: Date;
    affiliateUrl?: string;
    affiliateParam?: string;
}
interface TrackedLink {
    pageLink: string;
    utmCampaign: string;
    utmContent: string;
    affiliateLink?: string;
}
declare function trackedLink(s: LinkSpec): TrackedLink;

/** RFC 4180-ish CSV reader (quotes, embedded commas and newlines, BOM). Returns rows of strings. */
declare function parseCsv(text: string): string[][];
/** Rows as objects keyed by the (lower-cased, trimmed) header. */
declare function csvObjects(text: string): Record<string, string>[];
declare function toCsv(rows: Record<string, unknown>[], columns?: string[]): string;

export { type AbReadResult, type ArticleCheck, type AuditIssue, type AuditReport, type Brand, type BrandMetrics, BrandSchema, CITATION_CATEGORIES, type CitationCategory, CitationRuleSchema, type Config, ConfigSchema, type DB, type DeskArticle, type DeskStatus, type Diagnosis, type Driver, ENGINES, ENGINE_IDS, type EngineId, type EngineMeta, type EngineResult, type Fetcher, type Gtm, GtmSchema, INTENTS, type Intent, LOG_TABS, type Lens, LensSchema, type LinkSpec, type LogRow, type LogTab, PROMPT_TYPES, type PageCheckResult, type PageInfo, type PerfReport, type Persona, PersonaSchema, type PromptDraft, type PromptRow, type PromptType, type QuestionInput, type RankedQuestion, Robots, type RunEvent, type RunFacts, type RunFilter, type RunJob, type RunOptions, type RunRow, type Summary, TRIGGER_WORDS, type Topic, TopicSchema, type TrackedLink, type ValidationIssue, abRead, abSize, addLog, analyzeExecution, askClaude, askClaudeJson, averagePosition, brandTable, buildSummary, checkArticle, checkHtml, citationCoverage, citationShare, classifyAll, classifyCitation, configExists, configPath, csvObjects, dataDir, daysAgoET, deskApprove, deskGet, deskList, deskQueue, deskSetStatus, deskUpdate, diagnose, domainOf, fetchSiteText, findMentions, generatePrompts, httpFetcher, ingestAnswer, lensesOf, lessons, listLog, listPrompts, llmAvailable, loadClaims, loadConfig, loadRuns, mean, minimalConfig, num, openDb, openMemoryDb, pageCheck, parseCsv, parsePage, parsePromptsCsv, parseQuestionsCsv, parseSearchConsoleCsv, pct, planJobs, projectRoot, promptBreakdown, promptId, proposeConfig, rankQuestions, reanalyzeAll, recommend, renderArticleCheck, renderAudit, renderDashboard, renderDesk, renderDiagnosis, renderLogRows, renderMarkdown, renderPageCheck, renderPerformance, renderRanking, runAll, saveConfig, searchPerformance, sentimentPositive, setPromptActive, shareOfVoice, sinceToDate, siteAudit, sparkline, storeExecution, toCsv, todayET, trackedBrands, trackedLink, upsertPrompts, validatePrompt, visibility, visibilityRank };
