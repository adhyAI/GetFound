import type { Config } from "../config/schema.js";
import { trackedBrands } from "../config/schema.js";

export interface Mention {
  brand: string;
  position: number; // 1 = first brand mentioned in the answer
  index: number; // char offset of first occurrence
}

function escapeRe(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/**
 * Find tracked brands in an answer and order them by first appearance.
 * Matching: exact name or alias, word-bounded, case-insensitive. (Profound: string + fuzzy + LLM review;
 * we do string here and leave the LLM pass to `discoverBrands`.)
 */
export function findMentions(answer: string, cfg: Config): Mention[] {
  const found: Mention[] = [];
  for (const b of trackedBrands(cfg)) {
    const names = [b.name, ...b.aliases].filter(Boolean);
    let best = -1;
    for (const n of names) {
      const re = new RegExp(`(?<![\\w@/.-])${escapeRe(n)}(?![\\w-])`, "i");
      const m = re.exec(answer);
      if (m && (best === -1 || m.index < best)) best = m.index;
    }
    if (best >= 0) found.push({ brand: b.name, position: 0, index: best });
  }
  found.sort((a, b) => a.index - b.index);
  found.forEach((m, i) => (m.position = i + 1));
  return found;
}

/** Position of all brands (tracked + discovered) so Average Position counts untracked brands that appear earlier. */
export function mergePositions(tracked: Mention[], discovered: string[], answer: string): Mention[] {
  const all = [...tracked];
  const have = new Set(tracked.map((m) => m.brand.toLowerCase()));
  for (const name of discovered) {
    if (have.has(name.toLowerCase())) continue;
    const re = new RegExp(`(?<![\\w@/.-])${escapeRe(name)}(?![\\w-])`, "i");
    const m = re.exec(answer);
    if (m) all.push({ brand: name, position: 0, index: m.index });
  }
  all.sort((a, b) => a.index - b.index);
  all.forEach((m, i) => (m.position = i + 1));
  return all;
}
