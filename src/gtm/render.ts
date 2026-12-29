/**
 * Fetch pages through the user's Chrome (same CDP session GetFound uses for the engines) so
 * sites that need JavaScript to show their text can still be audited. One page at a time.
 */
import type { Config } from "../config/schema.js";
import { openChrome } from "../engines/browser/cdp.js";
import { httpFetcher, type Fetched, type Fetcher } from "./html.js";

export async function renderedFetcher(cfg: Config): Promise<{ fetch: Fetcher; close: () => Promise<void> }> {
  const session = await openChrome(cfg, { headless: true });
  const page = await session.context.newPage();
  let chain: Promise<unknown> = Promise.resolve();
  const fetch: Fetcher = (url) => {
    if (/robots\.txt$|\.xml(\?|$)|\.txt(\?|$)/i.test(url)) return httpFetcher(url);
    const run = async (): Promise<Fetched> => {
      try {
        const resp = await page.goto(url, { waitUntil: "networkidle", timeout: 45000 }).catch(() => page.goto(url, { waitUntil: "domcontentloaded", timeout: 20000 }));
        await page.waitForTimeout(400);
        return { status: resp?.status() ?? 0, url: page.url(), redirected: page.url() !== url, xRobots: resp?.headers()["x-robots-tag"] ?? "", body: await page.content() };
      } catch (e) {
        return { status: 0, url, redirected: false, xRobots: "", body: "", error: e instanceof Error ? e.message : String(e) };
      }
    };
    const p = chain.then(run, run);
    chain = p.catch(() => {});
    return p;
  };
  return {
    fetch,
    close: async () => {
      await page.close().catch(() => {});
      await session.close();
    },
  };
}
