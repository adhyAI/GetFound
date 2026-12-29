import type { EngineId } from "../config/schema.js";

export interface EngineResult {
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

export interface EngineMeta {
  id: EngineId;
  name: string;
  url: string;
  /** Does the public UI expose fan-out queries? */
  showsFanouts: boolean;
}

export const ENGINES: Record<EngineId, EngineMeta> = {
  chatgpt: { id: "chatgpt", name: "ChatGPT", url: "https://chatgpt.com/?temporary-chat=true", showsFanouts: true },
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
