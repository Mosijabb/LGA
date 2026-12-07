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
// --- Query construction ---------------------------------------------------
// Every source has its own search-parameter name, but the search terms a user
// enters are the same: the free-text `query` plus any comma-separated
// `keywords`. `keywordTerms` / `searchString` normalize both into a single
// de-duplicated list so no source silently drops the user's terms.
function keywordTerms(query: SearchQueryContext): string[] {
  const fromQuery = query.query ? query.query.split(/[,;]+/).map((t) => t.trim()) : [];
  const fromKeywords = (query.keywords ?? []).map((k) => k.trim());
  return Array.from(new Set([...fromQuery, ...fromKeywords].filter((t) => t.length > 0)));
}

/** A space-joined search string used by APIs that accept one `q`/`search` field. */
function searchString(query: SearchQueryContext): string {
  return keywordTerms(query).join(" ");
}
import { safeFetch } from "@/lib/net/safe-fetch";

import type { FetchResult, JobConnector, JobSourceConfig, NormalizedJob, SearchQueryContext } from "./types";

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
    const search = searchString(query);
    if (search) url.searchParams.set("q", search);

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
    const search = searchString(query);
    if (search) url.searchParams.set("what", search);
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
// The feed URL is the only user-controlled host any connector contacts (every
// other connector builds its URL on a fixed https origin), so it goes through
// `safeFetch`: private/loopback/link-local/metadata addresses are refused on
// every redirect hop, the connection is pinned to the validated IP, and the
// body is capped at 5 MB.

const FEED_HEADERS = {
  "User-Agent": USER_AGENT,
  Accept: "application/rss+xml, application/atom+xml, application/xml, text/xml;q=0.9, */*;q=0.1",
};

const rss: JobConnector = {
  providerType: "rss",
  name: "RSS / Atom job feed",
  requiresCredential: false,
  async test(config) {
    try {
      if (!config.endpoint) return { ok: false, message: "A feed URL is required." };
      // User-supplied URL: SSRF-hardened fetch (validated, pinned, size/time capped).
      const res = await safeFetch(config.endpoint, { headers: FEED_HEADERS, timeoutMs: 15_000 });
      return { ok: res.ok, message: res.ok ? "Feed reachable." : `HTTP ${res.status}` };
    } catch (error) {
      return { ok: false, message: safeMessage(error) };
    }
  },
  async fetch(config, query) {
    if (!config.endpoint) return { jobs: [], status: "error", message: "A feed URL is required." };
    try {
      const res = await safeFetch(config.endpoint, { headers: FEED_HEADERS, timeoutMs: 20_000 });
      if (!res.ok) return { jobs: [], status: "error", message: `Feed returned HTTP ${res.status}.` };
      const xml = res.text();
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

// --- Arbetsförmedlingen (Platsbanken JobSearch API) -------------------------

const ARBETSFORMEDLINGEN_SEARCH = "https://jobsearch.api.jobtechdev.se/search";
const ARBETSFORMEDLINGEN_AD_PAGE = "https://arbetsformedlingen.se/platsbanken/annonser";

/**
 * Platsbanken's JobSearch API is public and keyless. It is a search API, not a
 * bulk export, so each run asks for one bounded page of recently published ads.
 * The smart free-text engine is disabled so `q` matches the user's words literally.
 */
const arbetsformedlingen: JobConnector = {
  providerType: "arbetsformedlingen",
  name: "Arbetsförmedlingen / Platsbanken",
  requiresCredential: false,
  async test() {
    try {
      const url = new URL(ARBETSFORMEDLINGEN_SEARCH);
      url.searchParams.set("limit", "1");
      const data = await getJson(url.toString(), ARBETSFORMEDLINGEN_HEADERS);
      if (!Array.isArray(asRecord(data)?.hits)) {
        return { ok: false, message: "Platsbanken returned an unexpected response format." };
      }
      return { ok: true, message: "Platsbanken JobSearch API reachable." };
    } catch (error) {
      return { ok: false, message: safeMessage(error) };
    }
  },
  async fetch(config, query) {
    const url = new URL(ARBETSFORMEDLINGEN_SEARCH);
    url.searchParams.set("limit", String(Math.min(query.limit ?? config.requestLimit ?? 50, 100)));
    url.searchParams.set("published-after", publishedAfterIso(query.publicationDays ?? 14));
    const keyword = searchString(query).trim();
    if (keyword) url.searchParams.set("q", keyword);
    const region = ((config.config?.["region"] as string | undefined) ?? query.locations?.[0] ?? "").trim();
    if (region) url.searchParams.set("region", region);

    try {
      const data = await getJson(url.toString(), ARBETSFORMEDLINGEN_HEADERS);
      const record = asRecord(data);
      if (!record || !Array.isArray(record.hits)) {
        return { jobs: [], status: "error", message: "Platsbanken returned an unexpected response format." };
      }
      const hits = record.hits as Array<Record<string, unknown>>;
      const jobs = hits
        .map((hit) => arbetsformedlingenToNormalized(hit))
        .filter((job): job is NormalizedJob => job !== null);
      const total = asRecord(record.total)?.value;
      return { jobs, status: "ok", requested: typeof total === "number" ? total : hits.length };
    } catch (error) {
      return { jobs: [], status: "error", message: safeMessage(error) };
    }
  },
};

const ARBETSFORMEDLINGEN_HEADERS = { "x-feature-disable-smart-freetext": "true" };

function publishedAfterIso(days: number): string {
  return new Date(Date.now() - Math.max(1, days) * 24 * 60 * 60 * 1000).toISOString();
}

/** Full Platsbanken ad page, used when the API response has no `webpage_url`. */
function arbetsformedlingenAdUrl(id: string): string {
  return `${ARBETSFORMEDLINGEN_AD_PAGE}/${encodeURIComponent(id)}`;
}

function arbetsformedlingenToNormalized(item: Record<string, unknown>): NormalizedJob | null {
  const id = text(item.id);
  const title = text(item.headline);
  const sourceUrl = text(item.webpage_url) || (id ? arbetsformedlingenAdUrl(id) : "");
  if (!title || !sourceUrl) return null;

  const address = asRecord(item.workplace_address);
  const location = [text(address?.municipality), text(address?.region)].filter(Boolean).join(", ") || null;
  const description = stripHtml(text(asRecord(item.description)?.text));
  const salaryRaw = text(item.salary_description) || null;
  const { min, max, currency, raw } = parseSalary(salaryRaw ?? "");
  const workplaceModel = text(asRecord(item.workplace_model)?.label).toLowerCase();
  const isRemote = /distans|remote/.test(workplaceModel)
    ? true
    : /på plats|onsite|on-site/.test(workplaceModel)
      ? false
      : null;

  return {
    externalId: id || null,
    sourceUrl,
    title,
    company: text(asRecord(item.employer)?.name) || "Unknown employer",
    location,
    employmentType: arbetsformedlingenEmployment(
      text(asRecord(item.employment_type)?.label),
      text(asRecord(item.working_hours_type)?.label)
    ),
    salaryRaw: raw || salaryRaw,
    salaryMin: min,
    salaryMax: max,
    currency,
    isRemote,
    description,
    requirements: asArray<Record<string, unknown>>(asRecord(item.must_have)?.skills)
      .map((skill) => text(skill.label))
      .filter(Boolean),
    responsibilities: [],
    raw: item,
  };
}

/** Map Swedish employment and working-hours labels onto LGA's employment types. */
function arbetsformedlingenEmployment(employment: string, hours: string): string | null {
  const e = employment.toLowerCase();
  const h = hours.toLowerCase();
  if (/vikariat|tillfällig/.test(e)) return "TEMPORARY";
  if (/säsong|projekt|konsult/.test(e)) return "CONTRACT";
  if (/praktik|lärling/.test(e)) return "INTERNSHIP";
  if (/deltid/.test(h)) return "PART_TIME";
  if (/heltid/.test(h) || /vanlig anställning/.test(e)) return "FULL_TIME";
  return detectEmploymentType(`${employment} ${hours}`);
}

// --- Ashby (public job board API) -------------------------------------------

/**
 * Ashby publishes a company's job board as keyless JSON. Only postings flagged
 * `isListed` are public, so unlisted postings are never ingested.
 */
const ashby: JobConnector = {
  providerType: "ashby",
  name: "Ashby job board",
  requiresCredential: false,
  async test(config) {
    try {
      const board = ashbyBoard(config);
      if (!board) return { ok: false, message: "An Ashby job board name is required." };
      const data = await getJson(ashbyBoardUrl(board));
      if (!Array.isArray(asRecord(data)?.jobs)) {
        return { ok: false, message: "Ashby returned an unexpected response format." };
      }
      return { ok: true, message: "Ashby job board reachable." };
    } catch (error) {
      return { ok: false, message: safeMessage(error) };
    }
  },
  async fetch(config, query) {
    const board = ashbyBoard(config);
    if (!board) return { jobs: [], status: "error", message: "An Ashby job board name is required." };
    try {
      const data = await getJson(ashbyBoardUrl(board));
      const record = asRecord(data);
      if (!record || !Array.isArray(record.jobs)) {
        return { jobs: [], status: "error", message: "Ashby returned an unexpected response format." };
      }
      const listed = (record.jobs as Array<Record<string, unknown>>).filter((job) => job.isListed !== false);
      const limit = query.limit ?? config.requestLimit ?? 50;
      return {
        jobs: listed.slice(0, limit).map((item) => ashbyToNormalized(item, board)),
        status: "ok",
        requested: listed.length,
      };
    } catch (error) {
      return { jobs: [], status: "error", message: safeMessage(error) };
    }
  },
};

/** Accept a board name or a jobs.ashbyhq.com URL; reject anything that is not a plain slug. */
function ashbyBoard(config: JobSourceConfig): string | null {
  const raw = (config.config?.["board"] as string | undefined) ?? config.endpoint ?? "";
  const slug = raw.trim().replace(/^https?:\/\/jobs\.ashbyhq\.com\//i, "").split(/[/?#]/).filter(Boolean)[0] ?? "";
  // A board is a single path segment. Dots are allowed inside a name, but a
  // segment that is "." or ".." (or contains "..") would traverse the API path.
  if (slug.includes("..") || slug === ".") return null;
  return /^[A-Za-z0-9._-]+$/.test(slug) ? slug : null;
}

function ashbyBoardUrl(board: string): string {
  return `https://api.ashbyhq.com/posting-api/job-board/${encodeURIComponent(board)}?includeCompensation=true`;
}

function ashbyToNormalized(item: Record<string, unknown>, board: string): NormalizedJob {
  const id = text(item.id);
  const description = text(item.descriptionPlain) || stripHtml(text(item.descriptionHtml));
  const compensation = asRecord(item.compensation);
  const salaryRaw =
    text(compensation?.scrapeableCompensationSalarySummary) || text(compensation?.compensationTierSummary) || null;
  const { min, max, currency, raw } = parseSalary(salaryRaw ?? "");
  const workplace = text(item.workplaceType).toLowerCase();
  return {
    externalId: id || null,
    sourceUrl: text(item.jobUrl) || `https://jobs.ashbyhq.com/${encodeURIComponent(board)}/${encodeURIComponent(id)}`,
    title: text(item.title),
    company: board,
    location: text(item.location) || null,
    employmentType: ashbyEmployment(text(item.employmentType)),
    salaryRaw: raw || salaryRaw,
    salaryMin: min,
    salaryMax: max,
    currency,
    isRemote: item.isRemote === true || workplace === "remote" ? true : workplace === "onsite" ? false : null,
    description,
    requirements: extractList(description),
    responsibilities: [],
    raw: item,
  };
}

function ashbyEmployment(value: string): string | null {
  const mapped: Record<string, string> = {
    FullTime: "FULL_TIME",
    PartTime: "PART_TIME",
    Intern: "INTERNSHIP",
    Contract: "CONTRACT",
    Temporary: "TEMPORARY",
  };
  return mapped[value] ?? detectEmploymentType(value);
}

/** Himalayas remote jobs API */
const himalayas: JobConnector = {
  providerType: "himalayas",
  name: "Himalayas",
  requiresCredential: false,
  async test() {
    try {
      const url = "https://himalayas.app/jobs/api?limit=1";
      await getJson(url);
      return { ok: true, message: "Himalayas API reachable." };
    } catch (error) {
      return { ok: false, message: safeMessage(error) };
    }
  },
  async fetch(config, query) {
    const url = new URL("https://himalayas.app/jobs/api");
    url.searchParams.set("limit", String(Math.min(query.limit ?? config.requestLimit ?? 50, 100)));
    const search = searchString(query);
    if (search) url.searchParams.set("search", search);
    if (query.remote === "REMOTE") url.searchParams.set("remote", "true");

    try {
      const data = await getJson(url.toString());
      const record = asRecord(data);
      if (!record || !Array.isArray(record.jobs)) {
        return { jobs: [], status: "error", message: "Himalayas returned unexpected format." };
      }
      const jobs = (record.jobs as Array<Record<string, unknown>>)
        .slice(0, query.limit ?? config.requestLimit ?? 50)
        .map((item) => himalayasToNormalized(item));
      return { jobs, status: "ok", requested: jobs.length };
    } catch (error) {
      return { jobs: [], status: "error", message: safeMessage(error) };
    }
  },
};

function himalayasToNormalized(item: Record<string, unknown>): NormalizedJob {
  const id = text(item.id);
  const title = text(item.title);
  const company = text(item.companyName) || text(asRecord(item.company)?.name);
  const location = text(item.location);
  const url = text(item.url) || `https://himalayas.app/jobs/${id}`;
  const description = stripHtml(text(item.description));
  const salaryRaw = text(item.salary) || null;
  const { min, max, currency, raw } = parseSalary(salaryRaw ?? "");
  const isRemote = item.isRemote === true || /remote/i.test(`${location} ${description}`);
  const employmentType = detectEmploymentType(`${text(item.employmentType)} ${text(item.jobType)}`);

  return {
    externalId: id || null,
    sourceUrl: url,
    title,
    company: company || "Unknown",
    location,
    employmentType,
    salaryRaw: raw || salaryRaw,
    salaryMin: min,
    salaryMax: max,
    currency,
    isRemote,
    description,
    requirements: extractList(description),
    responsibilities: [],
    raw: item,
  };
}

/** Remotive jobs API */
const remotive: JobConnector = {
  providerType: "remotive",
  name: "Remotive",
  requiresCredential: false,
  async test() {
    try {
      const url = "https://remotive.com/api/remote-jobs?limit=1";
      await getJson(url);
      return { ok: true, message: "Remotive API reachable." };
    } catch (error) {
      return { ok: false, message: safeMessage(error) };
    }
  },
  async fetch(config, query) {
    const url = new URL("https://remotive.com/api/remote-jobs");
    url.searchParams.set("limit", String(Math.min(query.limit ?? config.requestLimit ?? 50, 100)));
    const search = searchString(query);
    if (search) url.searchParams.set("search", search);

    try {
      const data = await getJson(url.toString());
      const record = asRecord(data);
      if (!record || !Array.isArray(record.jobs)) {
        return { jobs: [], status: "error", message: "Remotive returned unexpected format." };
      }
      const jobs = (record.jobs as Array<Record<string, unknown>>)
        .slice(0, query.limit ?? config.requestLimit ?? 50)
        .map((item) => remotiveToNormalized(item));
      return { jobs, status: "ok", requested: jobs.length };
    } catch (error) {
      return { jobs: [], status: "error", message: safeMessage(error) };
    }
  },
};

function remotiveToNormalized(item: Record<string, unknown>): NormalizedJob {
  const id = text(item.id);
  const title = text(item.title);
  const company = text(item.company_name);
  const location = text(item.candidate_required_location) || "Remote";
  const url = text(item.url);
  const description = stripHtml(text(item.description));
  const salaryRaw = text(item.salary) || null;
  const { min, max, currency, raw } = parseSalary(salaryRaw ?? "");
  const employmentType = detectEmploymentType(text(item.job_type));

  return {
    externalId: id || null,
    sourceUrl: url,
    title,
    company: company || "Unknown",
    location,
    employmentType,
    salaryRaw: raw || salaryRaw,
    salaryMin: min,
    salaryMax: max,
    currency,
    isRemote: true,
    description,
    requirements: extractList(description),
    responsibilities: [],
    raw: item,
  };
}

/** RemoteOK jobs API */
const remoteok: JobConnector = {
  providerType: "remoteok",
  name: "RemoteOK",
  requiresCredential: false,
  async test() {
    try {
      const url = "https://remoteok.com/api";
      const data = await getJson(url);
      if (!Array.isArray(data) || data.length === 0) throw new Error("Empty response");
      return { ok: true, message: "RemoteOK API reachable." };
    } catch (error) {
      return { ok: false, message: safeMessage(error) };
    }
  },
  async fetch(config, query) {
    const url = "https://remoteok.com/api";
    try {
      const data = await getJson(url);
      if (!Array.isArray(data)) {
        return { jobs: [], status: "error", message: "RemoteOK returned unexpected format." };
      }
      const jobsData = data.slice(1) as Array<Record<string, unknown>>;
      let filtered = jobsData;
      if (query.query || query.keywords?.length) {
        const q = searchString(query).toLowerCase();
        filtered = filtered.filter(
          (j) =>
            text(j.position).toLowerCase().includes(q) ||
            text(j.company).toLowerCase().includes(q) ||
            text(j.tags).toLowerCase().includes(q)
        );
      }
      const limit = query.limit ?? config.requestLimit ?? 50;
      const jobs = filtered.slice(0, limit).map((item) => remoteokToNormalized(item));
      return { jobs, status: "ok", requested: jobs.length };
    } catch (error) {
      return { jobs: [], status: "error", message: safeMessage(error) };
    }
  },
};

function remoteokToNormalized(item: Record<string, unknown>): NormalizedJob {
  const id = text(item.id);
  const title = text(item.position);
  const company = text(item.company);
  const location = text(item.location) || "Remote";
  const url = text(item.url);
  const description = stripHtml(text(item.description));
  const salaryRaw = firstNonEmpty(text(item.salary), text(item.salary_min), text(item.salary_max));
  const { min, max, currency, raw } = parseSalary(salaryRaw ?? "");
  const isRemote = !/onsite|on-site|office/i.test(`${location} ${description}`);

  return {
    externalId: id || null,
    sourceUrl: url,
    title,
    company: company || "Unknown",
    location,
    employmentType: detectEmploymentType(text(item.contract)),
    salaryRaw: raw || salaryRaw,
    salaryMin: min,
    salaryMax: max,
    currency,
    isRemote,
    description,
    requirements: extractList(description),
    responsibilities: [],
    raw: item,
  };
}

/** Jobicy jobs API */
const jobicy: JobConnector = {
  providerType: "jobicy",
  name: "Jobicy",
  requiresCredential: false,
  async test() {
    try {
      const url = "https://jobicy.com/api/v2/remote-jobs?count=1";
      await getJson(url);
      return { ok: true, message: "Jobicy API reachable." };
    } catch (error) {
      return { ok: false, message: safeMessage(error) };
    }
  },
  async fetch(config, query) {
    const url = new URL("https://jobicy.com/api/v2/remote-jobs");
    url.searchParams.set("count", String(Math.min(query.limit ?? config.requestLimit ?? 50, 100)));
    const search = searchString(query);
    if (search) url.searchParams.set("search", search);
    if (query.locations?.[0]) url.searchParams.set("location", query.locations[0]);

    try {
      const data = await getJson(url.toString());
      const record = asRecord(data);
      if (!record || !Array.isArray(record.jobs)) {
        return { jobs: [], status: "error", message: "Jobicy returned unexpected format." };
      }
      const jobs = (record.jobs as Array<Record<string, unknown>>)
        .slice(0, query.limit ?? config.requestLimit ?? 50)
        .map((item) => jobicyToNormalized(item));
      return { jobs, status: "ok", requested: jobs.length };
    } catch (error) {
      return { jobs: [], status: "error", message: safeMessage(error) };
    }
  },
};

function jobicyToNormalized(item: Record<string, unknown>): NormalizedJob {
  const id = text(item.id);
  const title = text(item.jobTitle);
  const company = text(item.companyName);
  const location = text(item.jobGeo) || "Remote";
  const url = text(item.url);
  const description = stripHtml(text(item.jobDescription));
  const salaryRaw = firstNonEmpty(text(item.salary), text(item.annualSalaryMin), text(item.annualSalaryMax));
  const { min, max, currency, raw } = parseSalary(salaryRaw ?? "");
  const employmentType = detectEmploymentType(`${text(item.jobType)} ${text(item.jobIndustry)}`);

  return {
    externalId: id || null,
    sourceUrl: url,
    title,
    company: company || "Unknown",
    location,
    employmentType,
    salaryRaw: raw || salaryRaw,
    salaryMin: min,
    salaryMax: max,
    currency,
    isRemote: true,
    description,
    requirements: extractList(description),
    responsibilities: [],
    raw: item,
  };
}

/** Arbeitnow jobs API */
const arbeitnow: JobConnector = {
  providerType: "arbeitnow",
  name: "Arbeitnow",
  requiresCredential: false,
  async test() {
    try {
      const url = "https://www.arbeitnow.com/api/job-board-api?page=1&limit=1";
      await getJson(url);
      return { ok: true, message: "Arbeitnow API reachable." };
    } catch (error) {
      return { ok: false, message: safeMessage(error) };
    }
  },
  async fetch(config, query) {
    const url = new URL("https://www.arbeitnow.com/api/job-board-api");
    url.searchParams.set("limit", String(Math.min(query.limit ?? config.requestLimit ?? 50, 100)));
    url.searchParams.set("page", "1");
    const search = searchString(query);
    if (search) url.searchParams.set("search", search);

    try {
      const data = await getJson(url.toString());
      const record = asRecord(data);
      if (!record || !Array.isArray(record.data)) {
        return { jobs: [], status: "error", message: "Arbeitnow returned unexpected format." };
      }
      const jobs = (record.data as Array<Record<string, unknown>>)
        .slice(0, query.limit ?? config.requestLimit ?? 50)
        .map((item) => arbeitnowToNormalized(item));
      return { jobs, status: "ok", requested: jobs.length };
    } catch (error) {
      return { jobs: [], status: "error", message: safeMessage(error) };
    }
  },
};

function arbeitnowToNormalized(item: Record<string, unknown>): NormalizedJob {
  const id = text(item.id) || text(item.slug);
  const title = text(item.title);
  const company = text(item.companyName) || text(item.company);
  const location = text(item.location) || "Remote";
  const url = text(item.url);
  const description = stripHtml(text(item.description));
  const salaryRaw = firstNonEmpty(text(item.salaryMin), text(item.salaryMax), text(item.salary));
  const { min, max, currency, raw } = parseSalary(salaryRaw ?? "");
  const isRemote = item.remote === true || /remote/i.test(`${location} ${description}`);
  const employmentType = detectEmploymentType(text(item.jobType));

  return {
    externalId: id || null,
    sourceUrl: url,
    title,
    company: company || "Unknown",
    location,
    employmentType,
    salaryRaw: raw || salaryRaw,
    salaryMin: min,
    salaryMax: max,
    currency,
    isRemote,
    description,
    requirements: extractList(description),
    responsibilities: [],
    raw: item,
  };
}

/** EURES (European Job Mobility Portal) */
const eures: JobConnector = {
  providerType: "eures",
  name: "EURES",
  requiresCredential: false,
  async test() {
    try {
      const url = "https://ec.europa.eu/eures/eures-apps/searchengine/api/search?resultsPerPage=1";
      await getJson(url);
      return { ok: true, message: "EURES API reachable." };
    } catch (error) {
      return { ok: false, message: safeMessage(error) };
    }
  },
  async fetch(config, query) {
    const url = new URL("https://ec.europa.eu/eures/eures-apps/searchengine/api/search");
    url.searchParams.set("resultsPerPage", String(Math.min(query.limit ?? config.requestLimit ?? 50, 100)));
    url.searchParams.set("page", "1");
    const search = searchString(query);
    if (search) url.searchParams.set("keywords", search);
    if (query.countries?.[0]) url.searchParams.set("country", query.countries[0]);

    try {
      const data = await getJson(url.toString());
      const record = asRecord(data);
      if (!record || !Array.isArray(record.jvs)) {
        return { jobs: [], status: "error", message: "EURES returned unexpected format." };
      }
      const jobs = (record.jvs as Array<Record<string, unknown>>)
        .slice(0, query.limit ?? config.requestLimit ?? 50)
        .map((item) => euresToNormalized(item));
      return { jobs, status: "ok", requested: jobs.length };
    } catch (error) {
      return { jobs: [], status: "error", message: safeMessage(error) };
    }
  },
};

function euresToNormalized(item: Record<string, unknown>): NormalizedJob {
  const id = text(item.id) || text(item.jvId);
  const title = text(item.title);
  const employer = asRecord(item.employer);
  const company = text(employer?.name) || text(item.employerName);
  const locObj = asRecord(item.location);
  const location = firstNonEmpty(
    text(locObj?.city),
    text(locObj?.region),
    text(locObj?.country)
  );
  const url = text(item.url) || text(item.applicationUrl) || `https://ec.europa.eu/eures/eures-apps/searchengine/page/main?jvId=${id}`;
  const description = stripHtml(text(item.description));
  const salaryObj = asRecord(item.salary);
  const salaryRaw = firstNonEmpty(
    text(salaryObj?.min),
    text(salaryObj?.max),
    text(item.salaryText)
  );
  const { min, max, currency, raw } = parseSalary(salaryRaw ?? "");
  const isRemote = item.remote === true || /remote|telework/i.test(`${location} ${description}`);
  const employmentType = detectEmploymentType(
    `${text(item.contractType)} ${text(item.workingTimeType)} ${text(item.workSchedule)}`
  );

  return {
    externalId: id || null,
    sourceUrl: url,
    title,
    company: company || "Unknown",
    location,
    employmentType,
    salaryRaw: raw || salaryRaw,
    salaryMin: min,
    salaryMax: max,
    currency,
    isRemote,
    description,
    requirements: extractList(description),
    responsibilities: [],
    raw: item,
  };
}

/** Bundesagentur für Arbeit (Germany) */
const bundesagentur: JobConnector = {
  providerType: "bundesagentur",
  name: "Bundesagentur für Arbeit",
  requiresCredential: true,
  async test(config) {
    try {
      if (!config.secret) return { ok: false, message: "Client ID (API key) is required." };
      const url = `https://rest.arbeitsagentur.de/jobboerse/jobsuche-service/pc/v4/app/jobs?page=1&size=1`;
      const headers = { "X-API-Key": config.secret };
      await getJson(url, headers);
      return { ok: true, message: "Bundesagentur API reachable." };
    } catch (error) {
      return { ok: false, message: safeMessage(error) };
    }
  },
  async fetch(config, query) {
    if (!config.secret) return { jobs: [], status: "error", message: "Client ID (API key) is required." };
    const url = new URL("https://rest.arbeitsagentur.de/jobboerse/jobsuche-service/pc/v4/app/jobs");
    url.searchParams.set("size", String(Math.min(query.limit ?? config.requestLimit ?? 50, 100)));
    url.searchParams.set("page", "0");
    const search = searchString(query);
    if (search) url.searchParams.set("what", search);
    if (query.locations?.[0]) url.searchParams.set("where", query.locations[0]);
    if (query.remote === "REMOTE") url.searchParams.set("remote", "true");

    const headers = { "X-API-Key": config.secret };

    try {
      const data = await getJson(url.toString(), headers);
      const record = asRecord(data);
      if (!record || !Array.isArray(record.stellenangebote)) {
        return { jobs: [], status: "error", message: "Bundesagentur returned unexpected format." };
      }
      const jobs = (record.stellenangebote as Array<Record<string, unknown>>)
        .slice(0, query.limit ?? config.requestLimit ?? 50)
        .map((item) => bundesagenturToNormalized(item));
      return { jobs, status: "ok", requested: jobs.length };
    } catch (error) {
      return { jobs: [], status: "error", message: safeMessage(error) };
    }
  },
};

function bundesagenturToNormalized(item: Record<string, unknown>): NormalizedJob {
  const id = text(item.id) || text(item.refnr);
  const title = text(item.titel);
  const company = text(item.arbeitgeber);
  const ort = asRecord(item.arbeitsort);
  const location = firstNonEmpty(text(ort?.ort), text(ort?.region), text(ort?.land));
  const url = text(item.externeUrl) || text(item.link) || `https://jobboerse.arbeitsagentur.de/jobsuche/detail/${id}`;
  const description = stripHtml(text(item.beschreibung));
  const entgelt = asRecord(item.entgelt);
  const salaryRaw = firstNonEmpty(text(entgelt?.text), text(item.gehalt));
  const { min, max, currency, raw } = parseSalary(salaryRaw ?? "");
  const isRemote = item.homeoffice === true || /homeoffice|remote|telearbeit/i.test(`${location} ${description}`);
  const employmentType = detectEmploymentType(`${text(item.arbeitszeit)} ${text(item.befristung)}`);

  return {
    externalId: id || null,
    sourceUrl: url,
    title,
    company: company || "Unknown",
    location,
    employmentType,
    salaryRaw: raw || salaryRaw,
    salaryMin: min,
    salaryMax: max,
    currency,
    isRemote,
    description,
    requirements: extractList(description),
    responsibilities: [],
    raw: item,
  };
}

/** USAJOBS (US Federal) */
const usajobs: JobConnector = {
  providerType: "usajobs",
  name: "USAJOBS",
  requiresCredential: true,
  async test(config) {
    try {
      if (!config.secret) return { ok: false, message: "API Key is required." };
      const url = "https://data.usajobs.gov/api/search?ResultsPerPage=1";
      const headers = { "Authorization-Key": config.secret, "User-Agent": USER_AGENT };
      await getJson(url, headers);
      return { ok: true, message: "USAJOBS API reachable." };
    } catch (error) {
      return { ok: false, message: safeMessage(error) };
    }
  },
  async fetch(config, query) {
    if (!config.secret) return { jobs: [], status: "error", message: "API Key is required." };
    const url = new URL("https://data.usajobs.gov/api/search");
    url.searchParams.set("ResultsPerPage", String(Math.min(query.limit ?? config.requestLimit ?? 50, 100)));
    url.searchParams.set("Page", "1");
    const search = searchString(query);
    if (search) url.searchParams.set("Keyword", search);
    if (query.locations?.[0]) url.searchParams.set("LocationName", query.locations[0]);
    if (query.remote === "REMOTE") url.searchParams.set("TeleworkEligible", "true");

    const headers = { "Authorization-Key": config.secret, "User-Agent": USER_AGENT };

    try {
      const data = await getJson(url.toString(), headers);
      const record = asRecord(data);
      const searchResult = asRecord(record?.SearchResult);
      if (!record || !Array.isArray(searchResult?.SearchResultItems)) {
        return { jobs: [], status: "error", message: "USAJOBS returned unexpected format." };
      }
      const items = searchResult.SearchResultItems as Array<Record<string, unknown>>;
      const jobs = items
        .slice(0, query.limit ?? config.requestLimit ?? 50)
        .map((wrapper) => {
          const item = asRecord(wrapper.MatchedObjectDescriptor);
          return item ? usajobsToNormalized(item) : null;
        })
        .filter((job): job is NormalizedJob => job !== null);
      return { jobs, status: "ok", requested: jobs.length };
    } catch (error) {
      return { jobs: [], status: "error", message: safeMessage(error) };
    }
  },
};

function usajobsToNormalized(item: Record<string, unknown>): NormalizedJob {
  const id = text(item.PositionID) || text(item.PositionUri);
  const title = text(item.PositionTitle);
  const company = text(item.OrganizationName);
  const locDisplay = text(item.PositionLocationDisplay);
  const posLocation = asRecord(item.PositionLocation);
  const locName = Array.isArray(posLocation) ? text(posLocation[0]?.LocationName) : null;
  const location = firstNonEmpty(locDisplay, locName);
  const applyURI = Array.isArray(item.ApplyURI) ? item.ApplyURI : [];
  const url = text(item.PositionURI) || text(applyURI[0]) || `https://www.usajobs.gov/job/${id}`;
  const userArea = asRecord(item.UserArea);
  const details = asRecord(userArea?.Details);
  const description = stripHtml(
    text(details?.JobSummary) || text(details?.QualificationSummary) || text(item.QualificationSummary)
  );
  const remuneration = Array.isArray(item.PositionRemuneration) ? item.PositionRemuneration : [];
  const salaryRaw = firstNonEmpty(
    text(remuneration[0]?.MinimumRange),
    text(remuneration[0]?.MaximumRange),
    text(item.SalaryRange)
  );
  const { min, max, currency, raw } = parseSalary(salaryRaw ?? "");
  const isRemote = item.TeleworkEligible === "Yes" || /remote|telework/i.test(`${location} ${description}`);
  const schedule = Array.isArray(item.PositionSchedule) ? item.PositionSchedule : [];
  const offeringType = Array.isArray(item.PositionOfferingType) ? item.PositionOfferingType : [];
  const employmentType = detectEmploymentType(
    `${text(schedule[0]?.Name)} ${text(offeringType[0]?.Name)}`
  );

  return {
    externalId: id || null,
    sourceUrl: url,
    title,
    company: company || "Unknown",
    location,
    employmentType,
    salaryRaw: raw || salaryRaw,
    salaryMin: min,
    salaryMax: max,
    currency: currency || "USD",
    isRemote,
    description,
    requirements: extractList(description),
    responsibilities: [],
    raw: item,
  };
}

/** JobTech JobStream (Real-time Platsbanken sync) */
const jobtechJobstream: JobConnector = {
  providerType: "jobtech-jobstream",
  name: "JobTech JobStream",
  requiresCredential: false,
  async test() {
    try {
      const url = "https://jobstream.api.jobtechdev.se/stream?limit=1";
      await getJson(url);
      return { ok: true, message: "JobTech JobStream reachable." };
    } catch (error) {
      return { ok: false, message: safeMessage(error) };
    }
  },
  async fetch(config, query) {
    const url = new URL("https://jobstream.api.jobtechdev.se/stream");
    url.searchParams.set("limit", String(Math.min(query.limit ?? config.requestLimit ?? 50, 1000)));
    if (config.config?.cursor) url.searchParams.set("cursor", String(config.config.cursor));
    const search = searchString(query);
    if (search) url.searchParams.set("q", search);
    if (query.locations?.[0]) url.searchParams.set("region", query.locations[0]);
    if (query.companies?.length) url.searchParams.set("company", query.companies.join(","));

    try {
      const data = await getJson(url.toString());
      const record = asRecord(data);
      if (!record || !Array.isArray(record.hits)) {
        return { jobs: [], status: "error", message: "JobTech JobStream returned unexpected format." };
      }
      const hits = record.hits as Array<Record<string, unknown>>;
      const jobs = hits.map((hit) => jobtechJobstreamToNormalized(hit)).filter((j): j is NormalizedJob => j !== null);
      return { jobs, status: "ok", requested: hits.length };
    } catch (error) {
      return { jobs: [], status: "error", message: safeMessage(error) };
    }
  },
};

function jobtechJobstreamToNormalized(item: Record<string, unknown>): NormalizedJob | null {
  return arbetsformedlingenToNormalized(item);
}

/** JobTech Links (External Swedish job boards) */
const jobtechLinks: JobConnector = {
  providerType: "jobtech-links",
  name: "JobTech Links",
  requiresCredential: false,
  async test() {
    try {
      const url = "https://links.api.jobtechdev.se/search?limit=1";
      await getJson(url);
      return { ok: true, message: "JobTech Links reachable." };
    } catch (error) {
      return { ok: false, message: safeMessage(error) };
    }
  },
  async fetch(config, query) {
    const url = new URL("https://links.api.jobtechdev.se/search");
    url.searchParams.set("limit", String(Math.min(query.limit ?? config.requestLimit ?? 50, 100)));
    const search = searchString(query);
    if (search) url.searchParams.set("q", search);
    if (query.locations?.[0]) url.searchParams.set("region", query.locations[0]);

    try {
      const data = await getJson(url.toString());
      const record = asRecord(data);
      if (!record || !Array.isArray(record.hits)) {
        return { jobs: [], status: "error", message: "JobTech Links returned unexpected format." };
      }
      const hits = record.hits as Array<Record<string, unknown>>;
      const jobs = hits.map((hit) => jobtechLinksToNormalized(hit)).filter((j): j is NormalizedJob => j !== null);
      return { jobs, status: "ok", requested: hits.length };
    } catch (error) {
      return { jobs: [], status: "error", message: safeMessage(error) };
    }
  },
};

function jobtechLinksToNormalized(item: Record<string, unknown>): NormalizedJob | null {
  const normalized = arbetsformedlingenToNormalized(item);
  if (normalized) {
    normalized.raw = { ...normalized.raw as Record<string, unknown>, source: "jobtech-links" };
  }
  return normalized;
}

/** All built-in connectors, keyed by provider type. */
export const CONNECTORS: Record<string, JobConnector> = {
  greenhouse,
  lever,
  adzuna,
  rss,
  arbetsformedlingen,
  ashby,
  himalayas,
  remotive,
  remoteok,
  jobicy,
  arbeitnow,
  eures,
  bundesagentur,
  usajobs,
  "jobtech-jobstream": jobtechJobstream,
  "jobtech-links": jobtechLinks,
};

export function getConnector(providerType: string): JobConnector | null {
  return CONNECTORS[providerType] ?? null;
}

export { type NormalizedJob, type FetchResult, type SearchQueryContext };
