/**
 * Uncertainty for AEO metrics. Formulas in docs/statistics.md; fixtures in test/stats.test.ts.
 *
 * The statistical unit is the PROMPT, not the stored answer: the same prompts are asked every
 * day, so daily answers of one prompt are correlated and must not be counted as independent.
 *
 *   answers ─▶ per prompt per engine: value = share of qualifying answers naming us
 *           ─▶ per engine: estimate = mean over prompts
 *           ─▶ interval: bootstrap over DAYS (resample days, recompute, 1000 draws, 2.5–97.5 pct)
 *           ─▶ across engines: equal-weight mean, same day-bootstrap applied jointly
 *           ─▶ MDE: 1.96 · sd(day-over-day change of a prompt) / sqrt(prompts)
 */

export interface Obs {
  engine: string;
  promptId: string;
  date: string;
  /** 1 = names us, 0 = names a brand but not us. Answers naming no brand are not observations. */
  value: number;
}

export interface Estimate {
  value: number | null;
  lo: number | null;
  hi: number | null;
  /** distinct prompts with at least one observation */
  prompts: number;
  /** distinct days with at least one observation */
  days: number;
  /** minimum detectable effect in the same unit as value (null when it cannot be estimated) */
  mde: number | null;
  /** engines that contributed (1 → labelled "1 engine") */
  engines: number;
  note: "" | "no data" | "too few prompts" | "1 engine";
}

export const BOOTSTRAP_DRAWS = 1000;
export const MIN_PROMPTS = 5;
export const BASELINE_DAYS = 7;

/** Deterministic PRNG (mulberry32) so fixtures pin exact intervals. */
export function rng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export const mean = (xs: number[]): number | null => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null);
export const sd = (xs: number[]): number | null => {
  if (xs.length < 2) return null;
  const m = mean(xs)!;
  return Math.sqrt(xs.reduce((a, x) => a + (x - m) ** 2, 0) / (xs.length - 1));
};

export function percentile(sorted: number[], p: number): number {
  if (!sorted.length) return NaN;
  const i = (sorted.length - 1) * p;
  const lo = Math.floor(i),
    hi = Math.ceil(i);
  return sorted[lo] + (sorted[hi] - sorted[lo]) * (i - lo);
}

/** Per-prompt values for one engine: mean of the prompt's observations in the window. */
export function perPrompt(obs: Obs[]): Map<string, number> {
  const by = new Map<string, number[]>();
  for (const o of obs) (by.get(o.promptId) ?? by.set(o.promptId, []).get(o.promptId)!).push(o.value);
  return new Map([...by.entries()].map(([p, v]) => [p, mean(v)!]));
}

/** Mean over prompts of per-prompt values: the point estimate for one engine. */
export function engineEstimate(obs: Obs[]): number | null {
  return mean([...perPrompt(obs).values()]);
}

/** Equal-weight mean across engines of per-engine estimates (null when no engine has data). */
export function crossEngine(obs: Obs[]): number | null {
  const by = new Map<string, Obs[]>();
  for (const o of obs) (by.get(o.engine) ?? by.set(o.engine, []).get(o.engine)!).push(o);
  return mean([...by.values()].map(engineEstimate).filter((v): v is number => v !== null));
}

/**
 * Noise model: the day-over-day change of each prompt's own daily value on an engine. Pooled
 * standard deviation over all prompts and engines; null with fewer than two changes.
 */
export function dayToDaySd(obs: Obs[]): number | null {
  const by = new Map<string, Map<string, number[]>>();
  for (const o of obs) {
    const k = `${o.engine}\u0000${o.promptId}`;
    const days = by.get(k) ?? by.set(k, new Map()).get(k)!;
    (days.get(o.date) ?? days.set(o.date, []).get(o.date)!).push(o.value);
  }
  const changes: number[] = [];
  for (const days of by.values()) {
    const series = [...days.entries()].sort(([a], [b]) => (a < b ? -1 : 1)).map(([, v]) => mean(v)!);
    for (let i = 1; i < series.length; i++) changes.push(series[i] - series[i - 1]);
  }
  if (changes.length < 2) return null;
  // Changes are differences of two noisy values: var(change) = 2·var(noise).
  return sd(changes)! / Math.SQRT2;
}

/**
 * Estimate with a 95% bootstrap-over-days interval. `obs` may span several engines: the
 * estimate is then the equal-weight mean across engines and the bootstrap resamples days
 * jointly (the same day draw applies to every engine).
 */
export function estimate(obs: Obs[], opts: { draws?: number; seed?: number } = {}): Estimate {
  const engines = new Set(obs.map((o) => o.engine)).size;
  const prompts = new Set(obs.map((o) => o.promptId)).size;
  const dates = [...new Set(obs.map((o) => o.date))].sort();
  if (!obs.length) return { value: null, lo: null, hi: null, prompts: 0, days: 0, mde: null, engines: 0, note: "no data" };
  const value = crossEngine(obs)!;
  const byDay = new Map<string, Obs[]>();
  for (const o of obs) (byDay.get(o.date) ?? byDay.set(o.date, []).get(o.date)!).push(o);
  let lo: number | null = null,
    hi: number | null = null;
  if (dates.length >= 2) {
    const rand = rng(opts.seed ?? 20261229);
    const draws = opts.draws ?? BOOTSTRAP_DRAWS;
    const vals: number[] = [];
    for (let d = 0; d < draws; d++) {
      const sample: Obs[] = [];
      for (let i = 0; i < dates.length; i++) sample.push(...byDay.get(dates[Math.floor(rand() * dates.length)])!);
      const v = crossEngine(sample);
      if (v !== null) vals.push(v);
    }
    vals.sort((a, b) => a - b);
    lo = Math.max(0, percentile(vals, 0.025));
    hi = Math.min(1, percentile(vals, 0.975));
  }
  const noise = dayToDaySd(obs);
  const mde = noise === null ? null : (1.96 * noise) / Math.sqrt(Math.max(1, prompts));
  const note: Estimate["note"] = prompts < MIN_PROMPTS ? "too few prompts" : engines === 1 ? "1 engine" : "";
  return { value, lo, hi, prompts, days: dates.length, mde, engines, note };
}

// ---------- paired comparison (diagnose) ----------
export interface PairedResult {
  /** prompts present in both windows */
  n: number;
  /** mean per-prompt change (after − before) */
  diff: number | null;
  /** two-sided p-value of the paired t-test; null when n < 2 or no variance */
  p: number | null;
  significant: boolean;
  note: "" | "too few prompts" | "no variance";
}

/** Paired t-test on per-prompt means, before vs after, one engine. Significant at p < 0.05 and n ≥ MIN_PROMPTS. */
export function pairedTest(before: Obs[], after: Obs[], alpha = 0.05): PairedResult {
  const b = perPrompt(before),
    a = perPrompt(after);
  const d: number[] = [];
  for (const [p, v] of a) if (b.has(p)) d.push(v - b.get(p)!);
  const n = d.length;
  if (n < 2) return { n, diff: mean(d), p: null, significant: false, note: "too few prompts" };
  const m = mean(d)!,
    s = sd(d)!;
  if (s === 0) return { n, diff: m, p: m === 0 ? 1 : null, significant: false, note: m === 0 ? "" : "no variance" };
  const t = m / (s / Math.sqrt(n));
  const p = 2 * (1 - tCdf(Math.abs(t), n - 1));
  return { n, diff: m, p, significant: n >= MIN_PROMPTS && p < alpha, note: n < MIN_PROMPTS ? "too few prompts" : "" };
}

/** Student t CDF through the regularized incomplete beta function. */
export function tCdf(t: number, df: number): number {
  const x = df / (df + t * t);
  const ib = incompleteBeta(x, df / 2, 0.5);
  return t >= 0 ? 1 - 0.5 * ib : 0.5 * ib;
}

function logGamma(z: number): number {
  const c = [76.18009172947146, -86.50532032941677, 24.01409824083091, -1.231739572450155, 0.1208650973866179e-2, -0.5395239384953e-5];
  let x = z,
    y = z,
    tmp = x + 5.5;
  tmp -= (x + 0.5) * Math.log(tmp);
  let ser = 1.000000000190015;
  for (const v of c) ser += v / ++y;
  return -tmp + Math.log((2.5066282746310005 * ser) / x);
}

function incompleteBeta(x: number, a: number, b: number): number {
  if (x <= 0) return 0;
  if (x >= 1) return 1;
  const bt = Math.exp(logGamma(a + b) - logGamma(a) - logGamma(b) + a * Math.log(x) + b * Math.log(1 - x));
  return x < (a + 1) / (a + b + 2) ? (bt * betacf(x, a, b)) / a : 1 - (bt * betacf(1 - x, b, a)) / b;
}

function betacf(x: number, a: number, b: number): number {
  const MAXIT = 200,
    EPS = 3e-14,
    FPMIN = 1e-300;
  const qab = a + b,
    qap = a + 1,
    qam = a - 1;
  let c = 1,
    d = 1 - (qab * x) / qap;
  if (Math.abs(d) < FPMIN) d = FPMIN;
  d = 1 / d;
  let h = d;
  for (let m = 1; m <= MAXIT; m++) {
    const m2 = 2 * m;
    let aa = (m * (b - m) * x) / ((qam + m2) * (a + m2));
    d = 1 + aa * d;
    if (Math.abs(d) < FPMIN) d = FPMIN;
    c = 1 + aa / c;
    if (Math.abs(c) < FPMIN) c = FPMIN;
    d = 1 / d;
    h *= d * c;
    aa = (-(a + m) * (qab + m) * x) / ((a + m2) * (qap + m2));
    d = 1 + aa * d;
    if (Math.abs(d) < FPMIN) d = FPMIN;
    c = 1 + aa / c;
    if (Math.abs(c) < FPMIN) c = FPMIN;
    d = 1 / d;
    const del = d * c;
    h *= del;
    if (Math.abs(del - 1) < EPS) break;
  }
  return h;
}

/**
 * Overall verdict for diagnose: "within noise" unless at least two engines are significant,
 * and the overall move exceeds the minimum effect size (the existing 3-point rule).
 */
export function overallVerdict(perEngine: PairedResult[], overallDelta: number | null, minEffect = 0.03): { real: boolean; significantEngines: number; reason: string } {
  const sig = perEngine.filter((r) => r.significant).length;
  if (overallDelta === null) return { real: false, significantEngines: sig, reason: "no comparable data" };
  if (Math.abs(overallDelta) <= minEffect) return { real: false, significantEngines: sig, reason: `move of ${(Math.abs(overallDelta) * 100).toFixed(1)} pts is under the ${minEffect * 100}-pt minimum effect` };
  if (sig < 2) return { real: false, significantEngines: sig, reason: sig === 0 ? "no engine shows a change beyond its own prompt-level noise (p < 0.05)" : "only one engine shows a change beyond noise; a real move shows on more than one" };
  return { real: true, significantEngines: sig, reason: `${sig} engines show a change beyond noise (p < 0.05)` };
}
