// ---------------------------------------------------------------------------
// Shared helpers for job-source connectors (pure, no IO except `getJson`)
// ---------------------------------------------------------------------------
// Every connector file (connectors.ts, feed-connectors.ts, ats-connectors.ts,
// keyed-connectors.ts) builds on these, so parsing, salary detection, query
// construction and error hygiene behave the same for every source.
import type { SearchQueryContext } from "./types";

// --- Query construction ---------------------------------------------------
// Every source has its own search-parameter name, but the search terms a user
// enters are the same: the free-text `query` plus any comma-separated
// `keywords`. `keywordTerms` / `searchString` normalize both into a single
// de-duplicated list so no source silently drops the user's terms.
export function keywordTerms(query: SearchQueryContext): string[] {
  const fromQuery = query.query ? query.query.split(/[,;]+/).map((t) => t.trim()) : [];
  const fromKeywords = (query.keywords ?? []).map((k) => k.trim());
  return Array.from(new Set([...fromQuery, ...fromKeywords].filter((t) => t.length > 0)));
}

/** A space-joined search string used by APIs that accept one `q`/`search` field. */
export function searchString(query: SearchQueryContext): string {
  return keywordTerms(query).join(" ");
}

/**
 * Client-side keyword filter for sources that cannot search server-side.
 * A job passes when no terms were given, or when any term occurs in its
 * title, company or description (case-insensitive).
 */
export function matchesAnyTerm(haystack: string, query: SearchQueryContext): boolean {
  const terms = keywordTerms(query).map((t) => t.toLowerCase());
  if (terms.length === 0) return true;
  const text = haystack.toLowerCase();
  return terms.some((t) => text.includes(t));
}

// --- HTTP -------------------------------------------------------------------

export const USER_AGENT = "LagomiumJobAgent/1.0 (+https://lagomium.local)";

/**
 * GET (or POST) a JSON document from a fixed, trusted provider host.
 * User-supplied URLs must go through `safeFetch` instead (SSRF hardening).
 */
export async function getJson(url: string, headers: Record<string, string> = {}, timeoutMs = 15_000): Promise<unknown> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      headers: { "User-Agent": USER_AGENT, Accept: "application/json", ...headers },
      signal: controller.signal,
    });
    if (!res.ok) {
      throw new Error(`HTTP ${res.status}`);
    }
    return await res.json();
  } finally {
    clearTimeout(timer);
  }
}

/** GET a text document (RSS/XML) from a fixed, trusted provider host. */
export async function getText(url: string, headers: Record<string, string> = {}, timeoutMs = 20_000): Promise<string> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      headers: { ...FEED_HEADERS, ...headers },
      signal: controller.signal,
    });
    if (!res.ok) {
      throw new Error(`HTTP ${res.status}`);
    }
    return await res.text();
  } finally {
    clearTimeout(timer);
  }
}

// --- Value coercion ---------------------------------------------------------

export function asRecord(value: unknown): Record<string, unknown> | null {
  return typeof value === "object" && value !== null && !Array.isArray(value) ? (value as Record<string, unknown>) : null;
}

export function text(value: unknown): string {
  return typeof value === "string" ? value : value == null ? "" : String(value);
}

export function asArray<T>(value: unknown): T[] {
  return Array.isArray(value) ? (value as T[]) : [];
}

export function firstNonEmpty(...values: unknown[]): string | null {
  for (const v of values) {
    const s = text(v);
    if (s.trim()) return s;
  }
  return null;
}

// --- RSS / Atom -------------------------------------------------------------

export const FEED_HEADERS = {
  "User-Agent": USER_AGENT,
  Accept: "application/rss+xml, application/atom+xml, application/xml, text/xml;q=0.9, */*;q=0.1",
};

export interface FeedItem {
  title: string;
  link: string;
  description: string;
  guid: string;
  pubDate: string;
  company: string | null;
  location: string | null;
  /** The raw XML of the item, for source-specific extensions (e.g. Teamtailor `tt:` tags). */
  xml: string;
}

/** Decode the XML entities feeds use. `&amp;` goes last so `&amp;lt;` stays literal. */
export function decodeXmlEntities(value: string): string {
  return value
    .replace(/&#(\d+);/g, (_, code: string) => String.fromCodePoint(Number(code)))
    .replace(/&#x([0-9a-f]+);/gi, (_, code: string) => String.fromCodePoint(Number.parseInt(code, 16)))
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&amp;/g, "&");
}

/**
 * Inner text of the first `<tag>` element in `xml` (CDATA unwrapped, entities
 * decoded, markup kept so the caller can strip it). `tag` may carry a
 * namespace prefix (`tt:city`). Returns "" when the element is absent.
 */
export function xmlTag(xml: string, tag: string): string {
  const escaped = tag.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  // `(?:\s[^>]*)?` stops `<id>` from matching `<identifier>`; the capture group
  // is what callers read (a non-capturing group here returned "" for every tag).
  const m = new RegExp(`<${escaped}(?:\\s[^>]*)?>([\\s\\S]*?)<\\/${escaped}>`, "i").exec(xml);
  const inner = m?.[1];
  if (!inner) return "";
  const unwrapped = inner.replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1");
  // Content outside CDATA is entity-encoded markup; inside CDATA it is literal.
  return (/<!\[CDATA\[/.test(inner) ? unwrapped : decodeXmlEntities(unwrapped)).trim();
}

/** Minimal RSS/Atom item extraction without adding an XML dependency. */
export function parseRssItems(xml: string): FeedItem[] {
  const items: FeedItem[] = [];
  const itemPattern = /<(item|entry)(?:\s[^>]*)?>[\s\S]*?<\/\1>/gi;
  for (const match of xml.matchAll(itemPattern)) {
    const block = match[0];
    const atomLink = /<link\b[^>]*\bhref="([^"]+)"/i.exec(block)?.[1];
    items.push({
      title: stripHtml(xmlTag(block, "title")),
      link: decodeXmlEntities(atomLink ?? "") || stripHtml(xmlTag(block, "link")),
      description: xmlTag(block, "description") || xmlTag(block, "summary") || xmlTag(block, "content"),
      guid: stripHtml(xmlTag(block, "guid") || xmlTag(block, "id")),
      pubDate: stripHtml(xmlTag(block, "pubDate") || xmlTag(block, "published") || xmlTag(block, "updated")),
      company: stripHtml(xmlTag(block, "company")) || null,
      location: stripHtml(xmlTag(block, "location")) || null,
      xml: block,
    });
  }
  return items;
}

/** The feed's own title (`<channel><title>`), used as a company fallback. */
export function feedTitle(xml: string): string {
  const head = xml.split(/<(?:item|entry)[\s>]/i)[0] ?? "";
  return stripHtml(xmlTag(head, "title"));
}

/** Days since an RFC-822 / ISO date string, or null when it cannot be parsed. */
export function daysSince(value: string, now: Date = new Date()): number | null {
  const t = Date.parse(value);
  if (Number.isNaN(t)) return null;
  return Math.max(0, Math.floor((now.getTime() - t) / 86_400_000));
}

// --- Content helpers ----------------------------------------------------------

export function detectEmploymentType(text: string): string | null {
  const t = text.toLowerCase();
  if (/\bintern\b|\bapprentice\b/.test(t)) return "INTERNSHIP";
  if (/\bcontract\b|\bfreelance\b|\bcontractor\b/.test(t)) return "CONTRACT";
  if (/\bpart[- ]time\b/.test(t)) return "PART_TIME";
  if (/\btemporary\b|\btemp\b/.test(t)) return "TEMPORARY";
  if (/\bfull[- ]time\b|\bfulltime\b/.test(t) || /\bpermanent\b/.test(t)) return "FULL_TIME";
  return null;
}

export function parseSalary(raw: string): { min: number | null; max: number | null; currency: string | null; raw: string } {
  if (!raw) return { min: null, max: null, currency: null, raw: "" };
  const cleaned = raw.replace(/[^\d.,-]/g, " ").trim();
  const currencyMatch = raw.match(/([A-Za-z]{3})/);
  const currency = currencyMatch ? currencyMatch[1]!.toUpperCase() : null;
  const nums = cleaned.match(/\d[\d.,]*/g)?.map((n) => Number(n.replace(/,/g, ""))) ?? [];
  const min = nums.length > 0 ? Math.min(...nums) : null;
  const max = nums.length > 1 ? Math.max(...nums) : min;
  return { min, max, currency, raw: raw.slice(0, 200) };
}

export function extractList(html: string): string[] {
  const stripped = stripHtml(html);
  return stripped
    .split(/\n|•|·|;/)
    .map((s) => s.trim())
    .filter((s) => s.length > 2)
    .slice(0, 40);
}

export function stripHtml(html: string): string {
  // Decode entities FIRST: Greenhouse returns markup entity-encoded (`&lt;h2&gt;`),
  // so tags only become removable after decoding. `&amp;` is decoded last so an
  // encoded entity such as `&amp;lt;` is not double-decoded into a tag.
  return html
    .replace(/&nbsp;/g, " ")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&amp;/g, "&")
    .replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export function safeMessage(error: unknown): string {
  const message = error instanceof Error ? error.message : String(error);
  // Never surface raw provider bodies that may contain credentials.
  if (/api[_-]?key|secret|token|authorization|bearer/i.test(message)) {
    return "The source request was rejected (check credentials).";
  }
  return message.slice(0, 200);
}

/** A plain board/company slug: letters, digits, dot, dash, underscore. */
export function isPlainSlug(value: string): boolean {
  return /^[A-Za-z0-9][A-Za-z0-9._-]{0,99}$/.test(value);
}
