import type { EngineId } from "../../config/schema.js";
import type { EngineResult, RunJob } from "../types.js";

/**
 * Optional API drivers — the fast, schedulable path. NOT equivalent to front-end capture
 * (Profound's own distinction: API answers differ from what users see). Enabled with `--driver api`.
 * Keys: OPENAI_API_KEY, PERPLEXITY_API_KEY, GEMINI_API_KEY, ANTHROPIC_API_KEY.
 */
export function apiAvailable(engine: EngineId): boolean {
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

export async function runViaApi(job: RunJob, region: string): Promise<EngineResult> {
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
    return { answerText: "", citations: [], fanouts: [], status: "error", error: (err as Error).message.split("\n")[0] };
  }
}

async function post(url: string, headers: Record<string, string>, body: unknown): Promise<any> {
  const r = await fetch(url, { method: "POST", headers: { "content-type": "application/json", ...headers }, body: JSON.stringify(body) });
  if (!r.ok) throw new Error(`${url} → HTTP ${r.status}: ${(await r.text()).slice(0, 300)}`);
  return r.json();
}

async function openai(prompt: string, region: string): Promise<EngineResult> {
  const model = process.env.GETFOUND_OPENAI_MODEL ?? "gpt-5";
  const data = await post(
    "https://api.openai.com/v1/responses",
    { authorization: `Bearer ${process.env.OPENAI_API_KEY}` },
    { model, input: prompt, tools: [{ type: "web_search", user_location: { type: "approximate", country: region.slice(0, 2).toUpperCase() } }] },
  );
  const text: string[] = [];
  const cites: string[] = [];
  const fanouts: string[] = [];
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

async function perplexity(prompt: string, region: string): Promise<EngineResult> {
  const model = process.env.GETFOUND_PERPLEXITY_MODEL ?? "sonar-pro";
  const data = await post(
    "https://api.perplexity.ai/chat/completions",
    { authorization: `Bearer ${process.env.PERPLEXITY_API_KEY}` },
    { model, messages: [{ role: "user", content: prompt }], web_search_options: { user_location: { country: region.slice(0, 2).toUpperCase() } } },
  );
  const answer = data.choices?.[0]?.message?.content ?? "";
  const cites: string[] = (data.citations ?? data.search_results?.map((s: any) => s.url) ?? []).filter(Boolean);
  return { answerText: answer, citations: cites, fanouts: [], model, status: answer ? "ok" : "empty" };
}

async function gemini(prompt: string): Promise<EngineResult> {
  const model = process.env.GETFOUND_GEMINI_MODEL ?? "gemini-2.5-flash";
  const key = process.env.GEMINI_API_KEY ?? process.env.GOOGLE_API_KEY;
  const data = await post(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${key}`, {}, { contents: [{ parts: [{ text: prompt }] }], tools: [{ google_search: {} }] });
  const cand = data.candidates?.[0];
  const answer = (cand?.content?.parts ?? []).map((p: any) => p.text ?? "").join("");
  const gm = cand?.groundingMetadata ?? {};
  const cites: string[] = (gm.groundingChunks ?? []).map((c: any) => c.web?.uri).filter(Boolean);
  const fanouts: string[] = gm.webSearchQueries ?? [];
  return { answerText: answer, citations: cites, fanouts, model, status: answer ? "ok" : "empty" };
}

async function anthropic(prompt: string, region: string): Promise<EngineResult> {
  const model = process.env.GETFOUND_ANTHROPIC_MODEL ?? "claude-sonnet-5-6";
  const data = await post(
    "https://api.anthropic.com/v1/messages",
    { "x-api-key": process.env.ANTHROPIC_API_KEY!, "anthropic-version": "2023-06-01" },
    { model, max_tokens: 2048, messages: [{ role: "user", content: prompt }], tools: [{ type: "web_search_20250305", name: "web_search", max_uses: 5, user_location: { type: "approximate", country: region.slice(0, 2).toUpperCase() } }] },
  );
  const text: string[] = [];
  const cites: string[] = [];
  const fanouts: string[] = [];
  for (const b of data.content ?? []) {
    if (b.type === "text") {
      text.push(b.text);
      for (const c of b.citations ?? []) if (c.url) cites.push(c.url);
    }
    if (b.type === "server_tool_use" && b.input?.query) fanouts.push(b.input.query);
    if (b.type === "web_search_tool_result") for (const r of b.content ?? []) if (r.url) cites.push(r.url);
  }
  return { answerText: text.join("\n"), citations: [...new Set(cites)], fanouts, model, status: text.length ? "ok" : "empty" };
}
