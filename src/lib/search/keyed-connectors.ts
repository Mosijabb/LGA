/**
 * Aggregator APIs that need the user's own API key (stored encrypted, passed in
 * as `config.secret`; never logged or echoed).
 *
 # JSearch (RapidAPI)
 * Google for Jobs aggregate, worldwide. `GET https://jsearch.p.rapidapi.com/search`
 * with `X-RapidAPI-Key`. A location is added to the query text ("… in Gothenburg"),
 * which is how the API expects it. Free tier: a small monthly request quota.
 *
 # Reed (UK)
 * `GET https://www.reed.co.uk/api/1.0/search` with HTTP Basic auth (key as the
 * username, empty password). Free key from reed.co.uk/developers.
 *
 * Not ported from the earlier apps: Findwork (software-developer jobs only) and
 * The Muse (its public API answers automated clients with HTTP 403).
 */
import {
  asArray,
  asRecord,
  daysSince,
  detectEmploymentType,
  extractList,
  getJson,
  safeMessage,
  searchString,
  stripHtml,
  text,
} from "./connector-utils";
import type { JobConnector, NormalizedJob, SearchQueryContext } from "./types";

function numberOrNull(value: unknown): number | null {
  const n = typeof value === "number" ? value : typeof value === "string" && value.trim() ? Number(value) : NaN;
  return Number.isFinite(n) && n > 0 ? n : null;
}

// --- JSearch -------------------------------------------------------------------

const JSEARCH_URL = "https://jsearch.p.rapidapi.com/search";
const JSEARCH_HOST = "jsearch.p.rapidapi.com";

function jsearchHeaders(secret: string): Record<string, string> {
  return { "X-RapidAPI-Key": secret, "X-RapidAPI-Host": JSEARCH_HOST };
}

/** JSearch's `date_posted` buckets for the profile's publication window. */
function jsearchDatePosted(days: number | undefined): string | null {
  if (!days || days <= 0) return null;
  if (days <= 1) return "today";
  if (days <= 3) return "3days";
  if (days <= 7) return "week";
  if (days <= 31) return "month";
  return null;
}

export function jsearchQuery(query: SearchQueryContext): string {
  const terms = searchString(query);
  const where = query.locations?.[0]?.trim();
  return [terms, where ? `in ${where}` : ""].filter(Boolean).join(" ");
}

export function jsearchToNormalized(item: Record<string, unknown>): NormalizedJob | null {
  const title = text(item.job_title).trim();
  const url = text(item.job_apply_link) || text(item.job_google_link);
  if (!title || !url) return null;
  const description = stripHtml(text(item.job_description));
  const highlights = asRecord(item.job_highlights);
  const min = numberOrNull(item.job_min_salary);
  const max = numberOrNull(item.job_max_salary);
  const currency = text(item.job_salary_currency) || null;
  const period = text(item.job_salary_period) || null;
  return {
    externalId: text(item.job_id) || null,
    sourceUrl: url,
    title,
    company: text(item.employer_name) || "Unknown",
    location: [text(item.job_city), text(item.job_state), text(item.job_country)].filter(Boolean).join(", ") || null,
    employmentType: detectEmploymentType(text(item.job_employment_type).replace(/^FULLTIME$/i, "full-time").replace(/^PARTTIME$/i, "part-time")),
    salaryRaw: min || max ? `${currency ?? ""} ${min ?? ""}–${max ?? ""}${period ? ` per ${period.toLowerCase()}` : ""}`.trim() : null,
    salaryMin: min,
    salaryMax: max ?? min,
    currency,
    isRemote: typeof item.job_is_remote === "boolean" ? item.job_is_remote : null,
    description,
    requirements: asArray<string>(highlights?.Qualifications).map((s) => stripHtml(text(s))).filter(Boolean).slice(0, 40),
    responsibilities: asArray<string>(highlights?.Responsibilities).map((s) => stripHtml(text(s))).filter(Boolean).slice(0, 40),
    raw: {
      source: "jsearch",
      jobId: text(item.job_id),
      publisher: text(item.job_publisher) || null,
      postedAt: text(item.job_posted_at_datetime_utc) || null,
      publishedDaysAgo: daysSince(text(item.job_posted_at_datetime_utc)),
    },
  };
}

const jsearch: JobConnector = {
  providerType: "jsearch",
  name: "JSearch (Google for Jobs)",
  requiresCredential: true,
  async test(config) {
    if (!config.secret) return { ok: false, message: "A RapidAPI key for JSearch is required." };
    try {
      const url = new URL(JSEARCH_URL);
      url.searchParams.set("query", "chemist");
      url.searchParams.set("num_pages", "1");
      const data = asRecord(await getJson(url.toString(), jsearchHeaders(config.secret), 20_000));
      return Array.isArray(data?.data)
        ? { ok: true, message: "JSearch reachable." }
        : { ok: false, message: "JSearch returned an unexpected response format." };
    } catch (error) {
      return { ok: false, message: safeMessage(error) };
    }
  },
  async fetch(config, query) {
    if (!config.secret) return { jobs: [], status: "error", message: "A RapidAPI key for JSearch is required." };
    const q = jsearchQuery(query);
    if (!q) return { jobs: [], status: "error", message: "JSearch needs search terms; add keywords to the search profile." };
    const url = new URL(JSEARCH_URL);
    url.searchParams.set("query", q);
    url.searchParams.set("page", "1");
    url.searchParams.set("num_pages", "1");
    const datePosted = jsearchDatePosted(query.publicationDays);
    if (datePosted) url.searchParams.set("date_posted", datePosted);
    if (query.remote === "REMOTE") url.searchParams.set("remote_jobs_only", "true");
    try {
      const data = asRecord(await getJson(url.toString(), jsearchHeaders(config.secret), 25_000));
      if (!data || !Array.isArray(data.data)) {
        return { jobs: [], status: "error", message: "JSearch returned an unexpected response format." };
      }
      const list = data.data as Array<Record<string, unknown>>;
      const jobs = list
        .map(jsearchToNormalized)
        .filter((job): job is NormalizedJob => job !== null)
        .slice(0, query.limit ?? config.requestLimit ?? 50);
      return { jobs, status: "ok", requested: list.length };
    } catch (error) {
      return { jobs: [], status: "error", message: safeMessage(error) };
    }
  },
};

// --- Reed ----------------------------------------------------------------------

const REED_URL = "https://www.reed.co.uk/api/1.0/search";

function reedHeaders(secret: string): Record<string, string> {
  return { Authorization: `Basic ${Buffer.from(`${secret}:`).toString("base64")}` };
}

export function reedToNormalized(item: Record<string, unknown>): NormalizedJob | null {
  const title = text(item.jobTitle).trim();
  const url = text(item.jobUrl);
  if (!title || !url) return null;
  const description = stripHtml(text(item.jobDescription));
  const min = numberOrNull(item.minimumSalary);
  const max = numberOrNull(item.maximumSalary);
  const currency = text(item.currency) || (min || max ? "GBP" : null);
  return {
    externalId: text(item.jobId) || null,
    sourceUrl: url,
    title,
    company: text(item.employerName) || "Unknown",
    location: text(item.locationName) || null,
    employmentType: detectEmploymentType(description),
    salaryRaw: min || max ? `${currency ?? ""} ${min ?? ""}–${max ?? ""}`.trim() : null,
    salaryMin: min,
    salaryMax: max ?? min,
    currency,
    isRemote: /\bremote\b/i.test(`${text(item.locationName)} ${title}`) ? true : null,
    description,
    requirements: extractList(description),
    responsibilities: [],
    raw: {
      source: "reed",
      jobId: text(item.jobId),
      date: text(item.date) || null,
      expirationDate: text(item.expirationDate) || null,
    },
  };
}

const reed: JobConnector = {
  providerType: "reed",
  name: "Reed (UK)",
  requiresCredential: true,
  async test(config) {
    if (!config.secret) return { ok: false, message: "A Reed API key is required." };
    try {
      const data = asRecord(await getJson(`${REED_URL}?resultsToTake=1`, reedHeaders(config.secret)));
      return Array.isArray(data?.results)
        ? { ok: true, message: "Reed reachable." }
        : { ok: false, message: "Reed returned an unexpected response format." };
    } catch (error) {
      return { ok: false, message: safeMessage(error) };
    }
  },
  async fetch(config, query) {
    if (!config.secret) return { jobs: [], status: "error", message: "A Reed API key is required." };
    const url = new URL(REED_URL);
    url.searchParams.set("resultsToTake", String(Math.min(query.limit ?? config.requestLimit ?? 50, 100)));
    const search = searchString(query);
    if (search) url.searchParams.set("keywords", search);
    if (query.locations?.[0]) url.searchParams.set("locationName", query.locations[0]);
    try {
      const data = asRecord(await getJson(url.toString(), reedHeaders(config.secret), 20_000));
      if (!data || !Array.isArray(data.results)) {
        return { jobs: [], status: "error", message: "Reed returned an unexpected response format." };
      }
      const list = data.results as Array<Record<string, unknown>>;
      const jobs = list
        .map(reedToNormalized)
        .filter((job): job is NormalizedJob => job !== null)
        .slice(0, query.limit ?? config.requestLimit ?? 50);
      return { jobs, status: "ok", requested: Number(data.totalResults ?? list.length) };
    } catch (error) {
      return { jobs: [], status: "error", message: safeMessage(error) };
    }
  },
};

export const KEYED_CONNECTORS: Record<string, JobConnector> = {
  jsearch,
  reed,
};
