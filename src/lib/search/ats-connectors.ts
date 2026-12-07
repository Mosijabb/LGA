/**
 * Public ATS job APIs (no credentials; a company slug selects the board).
 *
 # Workable
 * `GET https://apply.workable.com/api/v1/widget/accounts/{account}?details=true`
 * returns `{ name, jobs: [...] }` with HTML descriptions. There is no search
 * parameter, so the user's terms filter client-side.
 *
 # SmartRecruiters
 * `GET https://api.smartrecruiters.com/v1/companies/{company}/postings?q=&limit=`
 * returns `{ totalFound, content: [...] }` without descriptions; each posting's
 * description comes from `…/postings/{id}` (`jobAd.sections`). Detail requests
 * are capped and run a few at a time; a failed detail keeps the summary.
 *
 * Both replace the board `rss.xml` feeds an earlier app used: those URLs now
 * serve HTML (checked Dec 2026).
 */
import {
  asArray,
  asRecord,
  daysSince,
  detectEmploymentType,
  extractList,
  getJson,
  isPlainSlug,
  matchesAnyTerm,
  safeMessage,
  searchString,
  stripHtml,
  text,
} from "./connector-utils";
import type { JobConnector, JobSourceConfig, NormalizedJob } from "./types";

function slugFrom(config: JobSourceConfig, key: string): string | null {
  const raw = String(config.config?.[key] ?? config.endpoint?.split("/").filter(Boolean).pop() ?? "").trim();
  return raw && isPlainSlug(raw) ? raw : null;
}

// --- Workable -----------------------------------------------------------------

const WORKABLE_API = "https://apply.workable.com/api/v1/widget/accounts";

function workableToNormalized(item: Record<string, unknown>, company: string): NormalizedJob | null {
  const title = text(item.title).trim();
  const url = text(item.url) || text(item.shortlink);
  if (!title || !url) return null;
  const description = stripHtml(text(item.description));
  const locations = asArray<Record<string, unknown>>(item.locations)
    .filter((l) => l.hidden !== true)
    .map((l) => [text(l.city), text(l.country)].filter(Boolean).join(", "))
    .filter(Boolean);
  const fallback = [text(item.city), text(item.country)].filter(Boolean).join(", ");
  return {
    externalId: text(item.shortcode) || null,
    sourceUrl: url,
    title,
    company,
    location: locations.length > 0 ? locations.join("; ") : fallback || null,
    employmentType: detectEmploymentType(text(item.employment_type)),
    salaryRaw: null,
    salaryMin: null,
    salaryMax: null,
    currency: null,
    isRemote: typeof item.telecommuting === "boolean" ? item.telecommuting : null,
    description,
    requirements: extractList(description),
    responsibilities: [],
    raw: {
      source: "workable",
      shortcode: text(item.shortcode),
      department: text(item.department) || null,
      experience: text(item.experience) || null,
      publishedOn: text(item.published_on) || null,
      publishedDaysAgo: daysSince(text(item.published_on)),
    },
  };
}

const workable: JobConnector = {
  providerType: "workable",
  name: "Workable job board",
  requiresCredential: false,
  async test(config) {
    const account = slugFrom(config, "account");
    if (!account) return { ok: false, message: "A Workable account slug is required, e.g. acme from apply.workable.com/acme." };
    try {
      const data = asRecord(await getJson(`${WORKABLE_API}/${encodeURIComponent(account)}`));
      return Array.isArray(data?.jobs)
        ? { ok: true, message: "Workable board reachable." }
        : { ok: false, message: "Workable returned an unexpected response format." };
    } catch (error) {
      return { ok: false, message: safeMessage(error) };
    }
  },
  async fetch(config, query) {
    const account = slugFrom(config, "account");
    if (!account) return { jobs: [], status: "error", message: "A Workable account slug is required." };
    try {
      const data = asRecord(await getJson(`${WORKABLE_API}/${encodeURIComponent(account)}?details=true`, {}, 20_000));
      if (!data || !Array.isArray(data.jobs)) {
        return { jobs: [], status: "error", message: "Workable returned an unexpected response format." };
      }
      const company = text(data.name) || account;
      const list = data.jobs as Array<Record<string, unknown>>;
      const limit = query.limit ?? config.requestLimit ?? 50;
      const jobs = list
        .map((item) => workableToNormalized(item, company))
        .filter((job): job is NormalizedJob => job !== null)
        .filter((job) => matchesAnyTerm(`${job.title} ${job.description}`, query))
        .slice(0, limit);
      return { jobs, status: "ok", requested: list.length };
    } catch (error) {
      return { jobs: [], status: "error", message: safeMessage(error) };
    }
  },
};

// --- SmartRecruiters ---------------------------------------------------------

const SMARTRECRUITERS_API = "https://api.smartrecruiters.com/v1/companies";
/** Postings whose full description is fetched per run (each one is a request). */
const SMARTRECRUITERS_DETAIL_CAP = 25;
const SMARTRECRUITERS_DETAIL_CONCURRENCY = 5;

function smartRecruitersSections(detail: Record<string, unknown> | null): { description: string; requirements: string[] } {
  const sections = asRecord(asRecord(detail?.jobAd)?.sections);
  const section = (key: string) => stripHtml(text(asRecord(sections?.[key])?.text));
  const jobDescription = section("jobDescription");
  const qualifications = section("qualifications");
  const additional = section("additionalInformation");
  return {
    description: [jobDescription, qualifications, additional].filter(Boolean).join("\n\n"),
    requirements: extractList(qualifications),
  };
}

export function smartRecruitersToNormalized(
  item: Record<string, unknown>,
  detail: Record<string, unknown> | null,
  companySlug: string
): NormalizedJob | null {
  const id = text(item.id);
  const title = text(item.name).trim();
  if (!id || !title) return null;
  const location = asRecord(item.location);
  const company = text(asRecord(item.company)?.name) || companySlug;
  const employment = text(asRecord(item.typeOfEmployment)?.label);
  const { description, requirements } = smartRecruitersSections(detail);
  const summary = [text(asRecord(item.function)?.label), text(asRecord(item.industry)?.label), text(asRecord(item.experienceLevel)?.label)]
    .filter(Boolean)
    .join(" · ");
  return {
    externalId: id,
    sourceUrl: text(detail?.postingUrl) || `https://jobs.smartrecruiters.com/${encodeURIComponent(companySlug)}/${encodeURIComponent(id)}`,
    title,
    company,
    location: text(location?.fullLocation) || [text(location?.city), text(location?.country).toUpperCase()].filter(Boolean).join(", ") || null,
    employmentType: detectEmploymentType(employment),
    salaryRaw: null,
    salaryMin: null,
    salaryMax: null,
    currency: null,
    isRemote: typeof location?.remote === "boolean" ? location.remote : null,
    description: description || summary || title,
    requirements,
    responsibilities: [],
    raw: {
      source: "smartrecruiters",
      id,
      experienceLevel: text(asRecord(item.experienceLevel)?.label) || null,
      hybrid: location?.hybrid ?? null,
      releasedDate: text(item.releasedDate) || null,
      publishedDaysAgo: daysSince(text(item.releasedDate)),
      detailFetched: detail !== null,
    },
  };
}

/** Run `fn` over `items` with at most `limit` in flight; results keep input order. */
async function mapLimited<T, R>(items: T[], limit: number, fn: (item: T, index: number) => Promise<R>): Promise<R[]> {
  const results = new Array<R>(items.length);
  let next = 0;
  const workers = Array.from({ length: Math.min(limit, items.length) }, async () => {
    while (next < items.length) {
      const index = next++;
      results[index] = await fn(items[index] as T, index);
    }
  });
  await Promise.all(workers);
  return results;
}

const smartrecruiters: JobConnector = {
  providerType: "smartrecruiters",
  name: "SmartRecruiters job board",
  requiresCredential: false,
  async test(config) {
    const company = slugFrom(config, "company");
    if (!company) return { ok: false, message: "A SmartRecruiters company identifier is required, e.g. BoschGroup." };
    try {
      const data = asRecord(await getJson(`${SMARTRECRUITERS_API}/${encodeURIComponent(company)}/postings?limit=1`));
      if (!Array.isArray(data?.content)) return { ok: false, message: "SmartRecruiters returned an unexpected response format." };
      return Number(data?.totalFound ?? 0) > 0
        ? { ok: true, message: "SmartRecruiters board reachable." }
        : { ok: false, message: "SmartRecruiters has no public postings for that company identifier (it is case-sensitive)." };
    } catch (error) {
      return { ok: false, message: safeMessage(error) };
    }
  },
  async fetch(config, query) {
    const company = slugFrom(config, "company");
    if (!company) return { jobs: [], status: "error", message: "A SmartRecruiters company identifier is required." };
    const limit = Math.min(query.limit ?? config.requestLimit ?? 50, 100);
    const url = new URL(`${SMARTRECRUITERS_API}/${encodeURIComponent(company)}/postings`);
    url.searchParams.set("limit", String(limit));
    const search = searchString(query);
    if (search) url.searchParams.set("q", search);
    try {
      const data = asRecord(await getJson(url.toString(), {}, 20_000));
      if (!data || !Array.isArray(data.content)) {
        return { jobs: [], status: "error", message: "SmartRecruiters returned an unexpected response format." };
      }
      const list = (data.content as Array<Record<string, unknown>>).slice(0, limit);
      const details = await mapLimited(list, SMARTRECRUITERS_DETAIL_CONCURRENCY, async (item, index) => {
        if (index >= SMARTRECRUITERS_DETAIL_CAP) return null;
        try {
          return asRecord(await getJson(`${SMARTRECRUITERS_API}/${encodeURIComponent(company)}/postings/${encodeURIComponent(text(item.id))}`));
        } catch {
          return null;
        }
      });
      const jobs = list
        .map((item, i) => smartRecruitersToNormalized(item, details[i] ?? null, company))
        .filter((job): job is NormalizedJob => job !== null);
      const missing = list.slice(0, SMARTRECRUITERS_DETAIL_CAP).filter((_, i) => details[i] === null).length;
      return {
        jobs,
        status: missing > 0 ? "partial" : "ok",
        message: missing > 0 ? `${missing} posting description(s) could not be loaded.` : undefined,
        requested: Number(data.totalFound ?? list.length),
      };
    } catch (error) {
      return { jobs: [], status: "error", message: safeMessage(error) };
    }
  },
};

export const ATS_CONNECTORS: Record<string, JobConnector> = {
  workable,
  smartrecruiters,
};
