/**
 * Concrete job-source connectors.
 *
 * Each adapter is small and testable. They never fabricate records: a source that
 * cannot be reached returns an `error` status with a safe message so the run
 * records the failure honestly.
 *
 # Greenhouse
 * Public job boards via `api.greenhouse.io/v1/boards/{board}/jobs?content=true`.
 * No API key is required for a board's public jobs (terms still apply to use).
 *
 # Lever
 * Public postings via `api.lever.co/v0/postings/{company}?mode=json`.
 *
 # Adzuna
 * `api.adzuna.com/v1/{country}/jobs/search/{page}` with an application_id/key.
 * Requires credentials and a region the account permits.
 *
 # RSS / custom URL
 * Parses an RSS/Atom feed of job items. Useful for career-page feeds.
 */
import type { FetchResult, JobConnector, NormalizedJob, SearchQueryContext } from "./types";

const USER_AGENT = "LagomiumJobAgent/1.0 (+https://lagomium.local)";

async function getJson(url: string, headers: Record<string, string> = {}, timeoutMs = 15_000): Promise<unknown> {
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

function asRecord(value: unknown): Record<string, unknown> | null {
  return typeof value === "object" && value !== null && !Array.isArray(value) ? (value as Record<string, unknown>) : null;
}

function text(value: unknown): string {
  return typeof value === "string" ? value : value == null ? "" : String(value);
}

function asArray<T>(value: unknown): T[] {
  return Array.isArray(value) ? (value as T[]) : [];
}

// --- Greenhouse -------------------------------------------------------------

const greenhouse: JobConnector = {
  providerType: "greenhouse",
  name: "Greenhouse public boards",
  requiresCredential: false,
  async test(config) {
    try {
      const board = (config.config?.["board"] as string | undefined) ?? config.endpoint?.split("/").slice(-1)[0];
      if (!board) return { ok: false, message: "A Greenhouse board token is required." };
      await getJson(`https://api.greenhouse.io/v1/boards/${encodeURIComponent(board)}/jobs?limit=1`);
      return { ok: true, message: "Greenhouse board reachable." };
    } catch (error) {
      return { ok: false, message: safeMessage(error) };
    }
  },
  async fetch(config, query) {
    const board = (config.config?.["board"] as string | undefined) ?? config.endpoint?.split("/").slice(-1)[0];
    if (!board) return { jobs: [], status: "error", message: "A Greenhouse board token is required." };

    // `content=true` includes the full description needed for fit assessment.
    const url = new URL(`https://api.greenhouse.io/v1/boards/${encodeURIComponent(board)}/jobs`);
    url.searchParams.set("content", "true");

    try {
      const data = (await getJson(url.toString())) as unknown;
      // The API wraps postings as `{ jobs: [...], meta }`. An unexpected shape is
      // reported as an error rather than silently treated as "no jobs".
      const list = greenhouseJobList(data);
      if (list === null) {
        return { jobs: [], status: "error", message: "Greenhouse returned an unexpected response format." };
      }
      const limit = query.limit ?? config.requestLimit ?? 50;
      const jobs = list.slice(0, limit).map((item) => greenhouseToNormalized(item, board));
      return { jobs, status: "ok", requested: list.length };
    } catch (error) {
      return { jobs: [], status: "error", message: safeMessage(error) };
    }
  },
};

/** Extract the postings array from a Greenhouse board response, or null if unrecognized. */
function greenhouseJobList(data: unknown): Array<Record<string, unknown>> | null {
  const record = asRecord(data);
  if (record && Array.isArray(record.jobs)) {
    return record.jobs as Array<Record<string, unknown>>;
  }
  return null;
}

function greenhouseToNormalized(item: Record<string, unknown>, board: string): NormalizedJob {
  const id = text(item.id);
  const url = text(item.absolute_url) || `https://boards.greenhouse.io/${board}/jobs/${id}`;
  const title = text(item.title);
  const company = text(item.company_name) || board;
  const locationRaw = item.location as { name?: string } | string | null;
  const location = typeof locationRaw === "string" ? locationRaw : locationRaw?.name ?? null;
  const content = text(item.content);
  const { min, max, currency, raw } = parseSalary(content);
  return {
    externalId: id || null,
    sourceUrl: url,
    title,
    company,
    location,
    employmentType: detectEmploymentType(content),
    salaryRaw: raw,
    salaryMin: min,
    salaryMax: max,
    currency,
    isRemote: /remote|work from home|wfh/i.test(content) ? true : /on-site|onsite|in office/i.test(content) ? false : null,
    description: stripHtml(content),
    requirements: extractList(stripHtml(content)),
    responsibilities: [],
    raw: item,
  };
}

// --- Lever ------------------------------------------------------------------

const lever: JobConnector = {
  providerType: "lever",
  name: "Lever public postings",
  requiresCredential: false,
  async test(config) {
    try {
      const company = (config.config?.["company"] as string | undefined) ?? config.endpoint?.split("/").filter(Boolean).pop();
      if (!company) return { ok: false, message: "A Lever company slug is required." };
      await getJson(`https://api.lever.co/v0/postings/${encodeURIComponent(company)}?mode=json&limit=1`);
      return { ok: true, message: "Lever company reachable." };
    } catch (error) {
      return { ok: false, message: safeMessage(error) };
    }
  },
  async fetch(config, query) {
    const company = (config.config?.["company"] as string | undefined) ?? config.endpoint?.split("/").filter(Boolean).pop();
    if (!company) return { jobs: [], status: "error", message: "A Lever company slug is required." };

    const url = new URL(`https://api.lever.co/v0/postings/${encodeURIComponent(company)}`);
    url.searchParams.set("mode", "json");
    url.searchParams.set("limit", String(Math.min(query.limit ?? config.requestLimit ?? 50, 200)));
    if (query.query) url.searchParams.set("q", query.query);

    try {
      const data = (await getJson(url.toString())) as unknown;
      const list = asArray<Record<string, unknown>>(data);
      const jobs = list.slice(0, query.limit ?? config.requestLimit ?? 50).map((item) => leverToNormalized(item, company));
      return { jobs, status: "ok", requested: list.length };
    } catch (error) {
      return { jobs: [], status: "error", message: safeMessage(error) };
    }
  },
};

function leverToNormalized(item: Record<string, unknown>, company: string): NormalizedJob {
  const id = text(item.id);
  const url = text(item.hostedUrl) || text(item.url);
  const categories = (item.categories as Record<string, unknown>) ?? {};
  const extra = (item.extra as Record<string, unknown>) ?? {};
  const description = text(item.description);
  const additional = text(item.descriptionAdditional);
  const location = text(categories.location) || text(extra.location) || null;
  const salaryText = firstNonEmpty(extra.salaryRange, extra.salary, text(categories.salaryRange)) ?? "";
  const { min, max, currency, raw } = parseSalary(salaryText);
  return {
    externalId: id || null,
    sourceUrl: url,
    title: text(item.text) || text(categories.official) || text(extra.title),
    company: text(categories.company) || company,
    location,
    employmentType: detectEmploymentType(`${text(categories.workplaceType)} ${text(categories.commitment)}`),
    salaryRaw: raw || salaryText || null,
    salaryMin: min,
    salaryMax: max,
    currency,
    isRemote: /remote/i.test(`${location ?? ""} ${description}`) ? true : /onsite|on-site/i.test(`${location ?? ""}`) ? false : null,
    description: stripHtml(description),
    requirements: extractList(stripHtml(description)),
    responsibilities: extractList(stripHtml(additional)),
    raw: item,
  };
}

function firstNonEmpty(...values: unknown[]): string | null {
  for (const v of values) {
    const s = text(v);
    if (s.trim()) return s;
  }
  return null;
}

// --- Adzuna ----------------------------------------------------------------

const adzuna: JobConnector = {
  providerType: "adzuna",
  name: "Adzuna job search API",
  requiresCredential: true,
  async test(config) {
    try {
      if (!config.secret) return { ok: false, message: "Adzuna application ID and API key are required." };
      const country = (config.config?.["country"] as string) ?? "gb";
      const appId = text(config.config?.["appId"]) || text(config.secret.split(":")[0]);
      const appKey = text(config.secret.split(":")[1]) || (config.secret.includes(":") ? "" : config.secret);
      if (!appId || !appKey) return { ok: false, message: "Adzuna app ID and key are required." };
      const url = new URL(`https://api.adzuna.com/v1/${country}/jobs/search/1`);
      url.searchParams.set("app_id", appId);
      url.searchParams.set("app_key", appKey);
      url.searchParams.set("results_per_page", "1");
      await getJson(url.toString());
      return { ok: true, message: "Adzuna reachable." };
    } catch (error) {
      return { ok: false, message: safeMessage(error) };
    }
  },
  async fetch(config, query) {
    if (!config.secret) return { jobs: [], status: "error", message: "Adzuna credentials are not configured." };
    const country = (config.config?.["country"] as string) ?? "gb";
    const [appId, appKey] = parseAdzunaSecret(config.secret);
    if (!appId || !appKey) return { jobs: [], status: "error", message: "Adzuna credentials are malformed." };

    const url = new URL(`https://api.adzuna.com/v1/${country}/jobs/search/1`);
    url.searchParams.set("app_id", appId);
    url.searchParams.set("app_key", appKey);
    url.searchParams.set("results_per_page", String(Math.min(query.limit ?? config.requestLimit ?? 50, 50)));
    if (query.query) url.searchParams.set("what", query.query);
    if (query.locations?.[0]) url.searchParams.set("where", query.locations[0]);
    if (query.countries?.[0] && country !== query.countries[0]) {
      // Adzuna encodes the country in the path; use it when provided.
      url.pathname = `/v1/${query.countries[0]}/jobs/search/1`;
    }

    try {
      const data = (await getJson(url.toString())) as unknown;
      const results = asArray<Record<string, unknown>>((data as Record<string, unknown>)?.results);
      const jobs = results.slice(0, query.limit ?? config.requestLimit ?? 50).map((item) => adzunaToNormalized(item, country));
      return { jobs, status: "ok", requested: results.length };
    } catch (error) {
      return { jobs: [], status: "error", message: safeMessage(error) };
    }
  },
};

function parseAdzunaSecret(secret: string): [string, string] {
  if (secret.includes(":")) {
    const [a, b] = secret.split(":", 2);
    return [a ?? "", b ?? ""];
  }
  return ["", secret];
}

function adzunaToNormalized(item: Record<string, unknown>, country: string): NormalizedJob {
  const id = text(item.id);
  const url = text(item.redirect_url) || text(item.url);
  const title = text(item.title);
  const company = text(asRecord(item.company)?.display_name);
  const locationText = text(asRecord(item.location)?.display_name);
  const salaryRaw = text(item.salary_max) || text(item.salary_min) || text(item.salary_is_predicted) ? `min ${text(item.salary_min)} max ${text(item.salary_max)}` : null;
  const desc = text(item.description);
  const { min, max, currency, raw } = parseSalary(salaryRaw ?? "");
  return {
    externalId: id || null,
    sourceUrl: url,
    title,
    company,
    location: locationText,
    employmentType: detectEmploymentType(`${text(asRecord(item.category)?.label)} ${text(item.contract_time)}`),
    salaryRaw: raw || salaryRaw,
    salaryMin: min ?? (item.salary_min ? Number(item.salary_min) : null),
    salaryMax: max ?? (item.salary_max ? Number(item.salary_max) : null),
    currency: currency ?? (item.currency ? text(item.currency) : null),
    isRemote: /remote/i.test(`${locationText} ${desc}`) ? true : /on-site|onsite/i.test(`${locationText}`) ? false : null,
    description: stripHtml(desc),
    requirements: extractList(stripHtml(desc)),
    responsibilities: [],
    raw: { ...item, country },
  };
}

// --- RSS / custom URL -------------------------------------------------------

const rss: JobConnector = {
  providerType: "rss",
  name: "RSS / Atom job feed",
  requiresCredential: false,
  async test(config) {
    try {
      if (!config.endpoint) return { ok: false, message: "A feed URL is required." };
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 15_000);
      try {
        const res = await fetch(config.endpoint, { headers: { "User-Agent": USER_AGENT }, signal: controller.signal });
        return { ok: res.ok, message: res.ok ? "Feed reachable." : `HTTP ${res.status}` };
      } finally {
        clearTimeout(timer);
      }
    } catch (error) {
      return { ok: false, message: safeMessage(error) };
    }
  },
  async fetch(config, query) {
    if (!config.endpoint) return { jobs: [], status: "error", message: "A feed URL is required." };
    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 20_000);
      let xml: string;
      try {
        const res = await fetch(config.endpoint, { headers: { "User-Agent": USER_AGENT }, signal: controller.signal });
        if (!res.ok) return { jobs: [], status: "error", message: `Feed returned HTTP ${res.status}.` };
        xml = await res.text();
      } finally {
        clearTimeout(timer);
      }
      const items = parseRssItems(xml);
      const limit = query.limit ?? config.requestLimit ?? 50;
      return { jobs: items.slice(0, limit).map((item) => rssToNormalized(item)).filter(Boolean) as NormalizedJob[], status: "ok", requested: items.length };
    } catch (error) {
      return { jobs: [], status: "error", message: safeMessage(error) };
    }
  },
};

function rssToNormalized(item: Record<string, unknown>): NormalizedJob | null {
  const title = text(item.title);
  const url = text(item.link);
  if (!title || !url) return null;
  const description = stripHtml(text(item.description));
  const { min, max, currency, raw } = parseSalary(description);
  return {
    externalId: text(item.guid) || text(item.id) || null,
    sourceUrl: url,
    title,
    company: text(item.company) || "Unknown",
    location: text(item.location) || null,
    employmentType: detectEmploymentType(description),
    salaryRaw: raw || null,
    salaryMin: min,
    salaryMax: max,
    currency,
    isRemote: /remote/i.test(description) ? true : null,
    description,
    requirements: extractList(description),
    responsibilities: [],
    raw: item,
  };
}

/** Minimal RSS/Atom item extraction without adding an XML dependency. */
function parseRssItems(xml: string): Array<Record<string, unknown>> {
  const items: Array<Record<string, unknown>> = [];
  const itemPattern = /<(?:item|entry)[\s\S]*?<\/(?:item|entry)>/gi;
  const matches = xml.match(itemPattern) ?? [];
  for (const block of matches) {
    const pick = (tag: string): string => {
      const m = new RegExp(`<${tag}[^>]*>(?:[\\s\\S]*?)<\\/${tag}>`, "i").exec(block);
      const captured = m?.[1];
      return captured ? captured.replace(/<!\[CDATA\[([\s\S]*?)\]\]>/gi, "$1").replace(/<[^>]+>/g, "").trim() : "";
    };
    const linkMatch = /<link[^>]*href="([^"]+)"/i.exec(block);
    items.push({
      title: pick("title"),
      link: linkMatch?.[1] ?? pick("link"),
      description: pick("description") || pick("summary") || pick("content"),
      guid: pick("guid") || pick("id"),
      company: pick("company") || null,
      location: pick("location") || null,
    });
  }
  return items;
}

// --- Helpers ----------------------------------------------------------------

function detectEmploymentType(text: string): string | null {
  const t = text.toLowerCase();
  if (/\bintern\b|\bapprentice\b/.test(t)) return "INTERNSHIP";
  if (/\bcontract\b|\bfreelance\b|\bcontractor\b/.test(t)) return "CONTRACT";
  if (/\bpart[- ]time\b/.test(t)) return "PART_TIME";
  if (/\btemporary\b|\btemp\b/.test(t)) return "TEMPORARY";
  if (/\bfull[- ]time\b|\bfulltime\b/.test(t) || /\bpermanent\b/.test(t)) return "FULL_TIME";
  return null;
}

function parseSalary(raw: string): { min: number | null; max: number | null; currency: string | null; raw: string } {
  if (!raw) return { min: null, max: null, currency: null, raw: "" };
  const cleaned = raw.replace(/[^\d.,-]/g, " ").trim();
  const currencyMatch = raw.match(/([A-Za-z]{3})/);
  const currency = currencyMatch ? currencyMatch[1]!.toUpperCase() : null;
  const nums = cleaned.match(/\d[\d.,]*/g)?.map((n) => Number(n.replace(/,/g, ""))) ?? [];
  const min = nums.length > 0 ? Math.min(...nums) : null;
  const max = nums.length > 1 ? Math.max(...nums) : min;
  return { min, max, currency, raw: raw.slice(0, 200) };
}

function extractList(html: string): string[] {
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

function safeMessage(error: unknown): string {
  const message = error instanceof Error ? error.message : String(error);
  // Never surface raw provider bodies that may contain credentials.
  if (/api[_-]?key|secret|token|authorization|bearer/i.test(message)) {
    return "The source request was rejected (check credentials).";
  }
  return message.slice(0, 200);
}

/** All built-in connectors, keyed by provider type. */
export const CONNECTORS: Record<string, JobConnector> = {
  greenhouse,
  lever,
  adzuna,
  rss,
};

export function getConnector(providerType: string): JobConnector | null {
  return CONNECTORS[providerType] ?? null;
}

export { type NormalizedJob, type FetchResult, type SearchQueryContext };
