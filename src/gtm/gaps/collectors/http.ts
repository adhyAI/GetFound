/** Shared HTTP plumbing for the keyless collectors. Everything is injectable so tests use fixtures. */
import type { Seeds } from "../types.js";

export interface HttpResponse {
  status: number;
  body: string;
  headers: Record<string, string>;
}
export type HttpGet = (url: string, headers?: Record<string, string>) => Promise<HttpResponse>;

export const BROWSER_UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36";
export const CLIENT_UA = "GetFound/0.4 (+https://github.com/adhyAI/GetFound)";

export const httpGet: HttpGet = async (url, headers = {}) => {
  try {
    const r = await fetch(url, { headers: { "user-agent": CLIENT_UA, accept: "application/json, text/plain, */*", ...headers }, redirect: "follow", signal: AbortSignal.timeout(20000) });
    const h: Record<string, string> = {};
    r.headers.forEach((v, k) => (h[k.toLowerCase()] = v));
    return { status: r.status, body: await r.text(), headers: h };
  } catch (e) {
    return { status: 0, body: "", headers: {}, error: e instanceof Error ? e.message : String(e) } as HttpResponse & { error: string };
  }
};

export interface CollectorOptions {
  seeds: Seeds;
  /** Most items to return from this source. */
  max: number;
  get: HttpGet;
  sleep: (ms: number) => Promise<void>;
  /** Most requests this source may make (keeps keyless quotas intact). */
  maxQueries: number;
  token?: string;
  debug?: (m: string) => void;
}

export const defaultSleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

export function parseJson<T>(body: string): T | null {
  try {
    return JSON.parse(body) as T;
  } catch {
    return null;
  }
}

export const isBlocked = (status: number) => status === 401 || status === 403 || status === 429 || status === 503;

/** Common end of every collector: status from what came back. */
export function finish<T extends { items: unknown[]; queries: number }>(r: T, blocked: number, errors: string[]): T & { status: "ok" | "empty" | "blocked" | "error"; note?: string } {
  if (r.items.length) return { ...r, status: "ok", note: blocked ? `${blocked} of ${r.queries} requests blocked` : errors.length ? `${errors.length} requests failed` : undefined };
  if (r.queries === 0) return { ...r, status: "empty", note: errors[0] ?? "nothing to search" };
  if (blocked && blocked >= Math.ceil(r.queries / 2)) return { ...r, status: "blocked", note: `rate-limited or refused (${blocked} of ${r.queries} requests)` };
  if (errors.length >= r.queries) return { ...r, status: "error", note: errors[0] };
  return { ...r, status: "empty", note: "no matching items" };
}
