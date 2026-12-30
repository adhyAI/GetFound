import type { EngineId } from "../config/schema.js";

export interface EngineResult {
  answerText: string;
  /** Cited/linked URLs in order of appearance. */
  citations: string[];
  /** Search queries the engine exposed while answering (query fan-out), if visible. */
  fanouts: string[];
  model?: string;
  screenshotPath?: string;
  /**
   * ok            answer captured
   * empty         engine answered nothing (not a failure: AI Overviews often do not show)
   * blocked       login / captcha / challenge wall
   * selector_miss page loaded without a wall but our selectors matched nothing (engine redesign)
   * error         exception in the driver or the run loop
   */
  status: EngineStatus;
  error?: string;
  /** Answer was still growing when the timeout hit; stored as ok with truncated = 1 and excluded from visibility by default. */
  truncated?: boolean;
  /** How far the driver got (doctor --engines reads this). */
  stage?: "nav" | "input" | "answer" | "done";
}

export const ENGINE_STATUSES = ["ok", "empty", "blocked", "selector_miss", "error"] as const;
export type EngineStatus = (typeof ENGINE_STATUSES)[number];
/** Statuses that make `getfound run` exit 2. `empty` is an answer, not a failure. */
export const FAILURE_STATUSES: readonly EngineStatus[] = ["blocked", "selector_miss", "error"];

export interface EngineMeta {
  id: EngineId;
  name: string;
  url: string;
  /** Does the public UI expose fan-out queries? */
  showsFanouts: boolean;
}

export const ENGINES: Record<EngineId, EngineMeta> = {
  chatgpt: { id: "chatgpt", name: "ChatGPT", url: "https://chatgpt.com/", showsFanouts: true },
  perplexity: { id: "perplexity", name: "Perplexity", url: "https://www.perplexity.ai/", showsFanouts: true },
  gemini: { id: "gemini", name: "Gemini", url: "https://gemini.google.com/app", showsFanouts: false },
  claude: { id: "claude", name: "Claude", url: "https://claude.ai/new", showsFanouts: true },
  aimode: { id: "aimode", name: "Google AI Mode", url: "https://www.google.com/search?udm=50&q=", showsFanouts: true },
  aio: { id: "aio", name: "Google AI Overviews", url: "https://www.google.com/search?q=", showsFanouts: false },
};

export interface RunJob {
  promptId: string;
  promptText: string;
  /** Final text sent to the engine (persona prefix applied). */
  sentText: string;
  engine: EngineId;
  region: string;
  personaId: string;
  runDate: string;
}
