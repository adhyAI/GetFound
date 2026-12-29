/**
 * Tracked links: every published version gets its own code so a signup can be traced back to
 * the angle, format and version that earned it.
 *   utm_campaign = <product>-<yyyy>-<mm>
 *   utm_content  = <angle>-<format>-<version>-<mmdd>
 * The same code goes on the partner/affiliate link as a sub-id (PartnerStack: sid1).
 */
export interface LinkSpec {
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

export interface TrackedLink {
  pageLink: string;
  utmCampaign: string;
  utmContent: string;
  affiliateLink?: string;
}

const code = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, "").slice(0, 24);

export function trackedLink(s: LinkSpec): TrackedLink {
  const d = s.date ?? new Date();
  const yyyy = d.getFullYear();
  const mm = String(d.getMonth() + 1).padStart(2, "0");
  const dd = String(d.getDate()).padStart(2, "0");
  const utmCampaign = `${code(s.product)}-${yyyy}-${mm}`;
  const utmContent = `${code(s.angle)}-${code(s.format)}-${code(s.version)}-${mm}${dd}`;
  const u = new URL(s.pageUrl);
  u.searchParams.set("utm_source", code(s.source));
  u.searchParams.set("utm_medium", code(s.medium ?? defaultMedium(s.source)));
  u.searchParams.set("utm_campaign", utmCampaign);
  u.searchParams.set("utm_content", utmContent);
  const out: TrackedLink = { pageLink: u.toString(), utmCampaign, utmContent };
  if (s.affiliateUrl) {
    const a = new URL(s.affiliateUrl);
    a.searchParams.set(s.affiliateParam ?? "sid1", utmContent);
    out.affiliateLink = a.toString();
  }
  return out;
}

function defaultMedium(source: string): string {
  const s = source.toLowerCase();
  if (/linkedin|reddit|x|twitter|threads|instagram|tiktok|youtube|facebook/.test(s)) return "social";
  if (/email|newsletter/.test(s)) return "email";
  if (/event|webinar/.test(s)) return "event";
  if (/chatgpt|perplexity|gemini|claude|copilot/.test(s)) return "ai";
  return "referral";
}
