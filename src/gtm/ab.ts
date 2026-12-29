/**
 * Plan and read simple A/B tests (two proportions). No dependencies.
 * size: people needed per version at 95% confidence and 80% power.
 * read: two-sided z-test on conversion rates with a 95% interval on the difference.
 */

export function abSize(base: number, target: number): number {
  if (!(base > 0 && base < 1 && target > 0 && target < 1) || base === target) throw new Error("Give two different rates between 0 and 1, such as 0.02 0.03");
  return Math.ceil(((1.96 + 0.8416) ** 2 * (base * (1 - base) + target * (1 - target))) / (base - target) ** 2);
}

export interface AbReadResult {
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

/** Error function, Abramowitz & Stegun 7.1.26 (|error| < 1.5e-7). */
export function erf(x: number): number {
  const sign = x < 0 ? -1 : 1;
  const a = Math.abs(x);
  const t = 1 / (1 + 0.3275911 * a);
  const y = 1 - ((((1.061405429 * t - 1.453152027) * t + 1.421413741) * t - 0.284496736) * t + 0.254829592) * t * Math.exp(-a * a);
  return sign * y;
}

export function abRead(nA: number, convA: number, nB: number, convB: number): AbReadResult {
  if (Math.min(nA, nB) < 1 || convA < 0 || convA > nA || convB < 0 || convB > nB) throw new Error("Conversions must be between 0 and the number of people");
  const pa = convA / nA;
  const pb = convB / nB;
  const diff = pb - pa;
  const se = Math.sqrt((pa * (1 - pa)) / nA + (pb * (1 - pb)) / nB);
  const low = diff - 1.96 * se;
  const high = diff + 1.96 * se;
  const pct = (x: number) => `${(100 * x).toFixed(2)}%`;
  const head = `A ${pct(pa)} (${convA}/${nA})   B ${pct(pb)} (${convB}/${nB})`;
  if (Math.min(convA, convB, nA - convA, nB - convB) < 5) {
    return { rateA: pa, rateB: pb, diff, low, high, p: NaN, verdict: "hint_only", ahead: null, text: head + "\nHINT ONLY: fewer than 5 results in one group. Collect more data." };
  }
  const p = (convA + convB) / (nA + nB);
  const z = diff / Math.sqrt(p * (1 - p) * (1 / nA + 1 / nB));
  const pv = 2 * (1 - 0.5 * (1 + erf(Math.abs(z) / Math.SQRT2)));
  const sign = (x: number) => `${x >= 0 ? "+" : ""}${(100 * x).toFixed(2)}%`;
  let text = `${head}\nDifference (B minus A): ${sign(diff)}, likely between ${sign(low)} and ${sign(high)}. p = ${pv.toFixed(3)}`;
  const proven = pv < 0.05;
  const ahead = proven ? (pb > pa ? "B" : "A") : null;
  text += proven ? `\n${ahead} IS AHEAD, and chance alone is an unlikely reason. Counts as proven only if the sample size was planned before the test.` : "\nNOT PROVEN: this gap could be chance. Treat it as a hint.";
  return { rateA: pa, rateB: pb, diff, low, high, p: pv, verdict: proven ? "proven" : "not_proven", ahead, text };
}
