import { spawnSync } from "node:child_process";
import Anthropic from "@anthropic-ai/sdk";

export interface LlmOptions {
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
export async function askClaude(prompt: string, opts: LlmOptions): Promise<string> {
  const text = process.env.ANTHROPIC_API_KEY ? await viaSdk(prompt, opts) : viaCli(prompt, opts);
  return opts.json ? stripFences(text) : text;
}

export async function askClaudeJson<T>(prompt: string, opts: LlmOptions): Promise<T> {
  const raw = await askClaude(prompt, { ...opts, json: true });
  try {
    return JSON.parse(raw) as T;
  } catch {
    // try to find the first {...} or [...] block
    const m = raw.match(/[\[{][\s\S]*[\]}]/);
    if (m) return JSON.parse(m[0]) as T;
    throw new Error(`Claude did not return JSON:\n${raw.slice(0, 500)}`);
  }
}

async function viaSdk(prompt: string, opts: LlmOptions): Promise<string> {
  const client = new Anthropic();
  const res = await client.messages.create({
    model: opts.model,
    max_tokens: opts.maxTokens ?? 4096,
    system: opts.system,
    messages: [{ role: "user", content: prompt }],
  });
  return res.content
    .filter((b): b is Anthropic.TextBlock => b.type === "text")
    .map((b) => b.text)
    .join("");
}

function viaCli(prompt: string, opts: LlmOptions): string {
  const args = ["-p", "--output-format", "text", "--model", opts.model];
  if (opts.system) args.push("--system-prompt", opts.system);
  const cmd = process.platform === "win32" ? "claude.cmd" : "claude";
  const r = spawnSync(cmd, args, { input: prompt, encoding: "utf8", maxBuffer: 64 * 1024 * 1024, shell: process.platform === "win32" });
  if (r.error) {
    throw new Error(
      `Could not run the \`claude\` CLI (${r.error.message}). Either install Claude Code (npm i -g @anthropic-ai/claude-code) or set ANTHROPIC_API_KEY.`,
    );
  }
  if (r.status !== 0) throw new Error(`claude -p failed (exit ${r.status}): ${r.stderr?.slice(0, 500)}`);
  return r.stdout.trim();
}

function stripFences(s: string): string {
  return s
    .trim()
    .replace(/^```(?:json)?\s*/i, "")
    .replace(/\s*```$/, "")
    .trim();
}

export function llmAvailable(): { ok: boolean; via: "api" | "cli" | "none" } {
  if (process.env.ANTHROPIC_API_KEY) return { ok: true, via: "api" };
  const cmd = process.platform === "win32" ? "claude.cmd" : "claude";
  const r = spawnSync(cmd, ["--version"], { encoding: "utf8", shell: process.platform === "win32" });
  return r.status === 0 ? { ok: true, via: "cli" } : { ok: false, via: "none" };
}
