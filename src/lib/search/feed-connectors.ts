/**
 * Feed-based job sources (RSS), built on the shared feed parser.
 *
 # Teamtailor
 * Career sites publish `https://{site}/jobs.rss` (also on custom domains). The
 * host is user-supplied, so it is fetched with `safeFetch` (SSRF-hardened) and
 * validated at save time like a custom RSS feed. Locations, remote status and
 * department come from Teamtailor's `tt:` extension tags.
 *
 # Science Careers / Nature Careers
 * Both job boards run on the same platform and publish keyword-searchable RSS at
 * `/jobsrss/?keywords=…` (checked against the live feeds, Dec 2026). Item titles
 * are "Employer: Job title"; descriptions are "salary:\n\nEmployer:\nsummary\nLocation".
 * The academic boards matter for research roles (postdoc, faculty, institute).
 *
 * Previously-used feeds that no longer work were deliberately not ported:
 * Workable/SmartRecruiters `rss.xml` (now HTML; see ats-connectors.ts for their
 * JSON APIs), jobs.ac.uk `/rss/jobs` (404), the old Nature `/naturecareers/rss`
 * (404) and EURAXESS RSS (403 to automated clients).
 */
import { safeFetch } from "@/lib/net/safe-fetch";

import {
  FEED_HEADERS,
  daysSince,
  detectEmploymentType,
  extractList,
  feedTitle,
  getText,
  matchesAnyTerm,
  parseRssItems,
  parseSalary,
  safeMessage,
  searchString,
  stripHtml,
  xmlTag,
  type FeedItem,
} from "./connector-utils";
import type { JobConnector, JobSourceConfig, NormalizedJob } from "./types";

// --- Teamtailor ---------------------------------------------------------------

/** Accepts `acme.teamtailor.com`, `https://jobs.acme.se`, or a full `…/jobs.rss` URL. */
export function teamtailorFeedUrl(site: string): string | null {
  const trimmed = site.trim();
  if (!trimmed) return null;
  const withScheme = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
  let url: URL;
  try {
    url = new URL(withScheme);
  } catch {
    return null;
  }
  if (!url.pathname.endsWith(".rss")) {
    url.pathname = `${url.pathname.replace(/\/+$/, "").replace(/\/jobs$/, "")}/jobs.rss`;
  }
  if (!url.searchParams.has("per_page")) url.searchParams.set("per_page", "100");
  return url.toString();
}

function teamtailorSite(config: JobSourceConfig): string {
  return config.endpoint || String(config.config?.["site"] ?? "");
}

function teamtailorToNormalized(item: FeedItem, company: string): NormalizedJob | null {
  if (!item.title || !item.link) return null;
  const description = stripHtml(item.description);
  const cities = [...item.xml.matchAll(/<tt:location>([\s\S]*?)<\/tt:location>/gi)]
    .map((m) => {
      const block = m[1] ?? "";
      const city = stripHtml(xmlTag(block, "tt:city")) || stripHtml(xmlTag(block, "tt:name"));
      const country = stripHtml(xmlTag(block, "tt:country"));
      return [city, country].filter(Boolean).join(", ");
    })
    .filter(Boolean);
  const remoteStatus = stripHtml(xmlTag(item.xml, "remoteStatus")).toLowerCase();
  return {
    externalId: item.guid || null,
    sourceUrl: item.link,
    title: item.title,
    company: company || "Unknown",
    location: cities.length > 0 ? cities.join("; ") : null,
    employmentType: detectEmploymentType(description),
    // Teamtailor feeds carry no structured salary.
    salaryRaw: null,
    salaryMin: null,
    salaryMax: null,
    currency: null,
    // Teamtailor: none | hybrid | temporary | fully. Only "fully" is a remote job.
    isRemote: remoteStatus === "fully" ? true : remoteStatus === "none" || remoteStatus === "hybrid" ? false : null,
    description,
    requirements: extractList(description),
    responsibilities: [],
    raw: {
      source: "teamtailor",
      guid: item.guid,
      pubDate: item.pubDate,
      remoteStatus: remoteStatus || null,
      department: stripHtml(xmlTag(item.xml, "tt:department")) || null,
    },
  };
}

const teamtailor: JobConnector = {
  providerType: "teamtailor",
  name: "Teamtailor career site",
  requiresCredential: false,
  async test(config) {
    const url = teamtailorFeedUrl(teamtailorSite(config));
    if (!url) return { ok: false, message: "A Teamtailor career site is required, e.g. acme.teamtailor.com." };
    try {
      const res = await safeFetch(url, { headers: FEED_HEADERS, timeoutMs: 15_000 });
      if (!res.ok) return { ok: false, message: `HTTP ${res.status}` };
      return /<rss[\s>]/i.test(res.text())
        ? { ok: true, message: "Teamtailor career site reachable." }
        : { ok: false, message: "That address does not serve a Teamtailor job feed." };
    } catch (error) {
      return { ok: false, message: safeMessage(error) };
    }
  },
  async fetch(config, query) {
    const url = teamtailorFeedUrl(teamtailorSite(config));
    if (!url) return { jobs: [], status: "error", message: "A Teamtailor career site is required." };
    try {
      // The host is user-supplied: SSRF-hardened fetch (validated, pinned, size/time capped).
      const res = await safeFetch(url, { headers: FEED_HEADERS, timeoutMs: 20_000 });
      if (!res.ok) return { jobs: [], status: "error", message: `Teamtailor returned HTTP ${res.status}.` };
      const xml = res.text();
      if (!/<rss[\s>]/i.test(xml)) {
        return { jobs: [], status: "error", message: "That address does not serve a Teamtailor job feed." };
      }
      const company = feedTitle(xml);
      const items = parseRssItems(xml);
      const limit = query.limit ?? config.requestLimit ?? 50;
      const jobs = items
        .map((item) => teamtailorToNormalized(item, company))
        .filter((job): job is NormalizedJob => job !== null)
        .filter((job) => matchesAnyTerm(`${job.title} ${job.description}`, query))
        .slice(0, limit);
      return { jobs, status: "ok", requested: items.length };
    } catch (error) {
      return { jobs: [], status: "error", message: safeMessage(error) };
    }
  },
};

// --- Science Careers / Nature Careers (shared job-board platform) ------------

interface JobBoardFeed {
  providerType: string;
  name: string;
  /** Fixed provider URL of the keyword-searchable feed. */
  feedUrl: string;
}

/** "Employer: Job title" → { company, title }. A title without a colon keeps the whole text. */
export function splitEmployerTitle(raw: string): { company: string | null; title: string } {
  const idx = raw.indexOf(": ");
  if (idx <= 0) return { company: null, title: raw.trim() };
  return { company: raw.slice(0, idx).trim(), title: raw.slice(idx + 2).trim() };
}

/**
 * The feed description is a fixed template:
 *   "<salary>:\n\n<employer>:\n<summary>\n<location>"
 * The salary line is kept only when it has a number ("competitive:" is not a salary).
 */
export function parseJobBoardDescription(raw: string): { salary: string | null; summary: string; location: string | null } {
  const lines = stripHtmlKeepLines(raw)
    .split("\n")
    .map((l) => l.trim())
    .filter(Boolean);
  if (lines.length === 0) return { salary: null, summary: "", location: null };
  const first = lines[0] ?? "";
  const salaryText = first.endsWith(":") ? first.slice(0, -1).trim() : null;
  const rest = salaryText !== null ? lines.slice(1) : lines;
  // Drop the "Employer:" line that repeats the title prefix.
  const body = rest[0]?.endsWith(":") ? rest.slice(1) : rest;
  const location = body.length > 1 ? (body[body.length - 1] ?? null) : null;
  const summary = (location ? body.slice(0, -1) : body).join(" ");
  return { salary: salaryText && /\d/.test(salaryText) ? salaryText : null, summary, location };
}

function stripHtmlKeepLines(value: string): string {
  return value
    .split("\n")
    .map((line) => stripHtml(line))
    .join("\n");
}

function jobBoardToNormalized(item: FeedItem, board: JobBoardFeed): NormalizedJob | null {
  if (!item.title || !item.link) return null;
  const { company, title } = splitEmployerTitle(item.title);
  const { salary, summary, location } = parseJobBoardDescription(item.description);
  const { min, max, currency, raw } = parseSalary(salary ?? "");
  return {
    externalId: item.link.match(/\/job\/(\d+)\//)?.[1] ?? (item.guid || null),
    sourceUrl: item.link,
    title,
    company: company || board.name,
    location,
    employmentType: detectEmploymentType(`${title} ${summary}`),
    salaryRaw: salary ? raw : null,
    salaryMin: salary ? min : null,
    salaryMax: salary ? max : null,
    currency: salary ? currency : null,
    isRemote: /\bremote\b/i.test(`${location ?? ""} ${summary}`) ? true : null,
    description: summary || title,
    requirements: [],
    responsibilities: [],
    raw: { source: board.providerType, guid: item.guid, pubDate: item.pubDate, publishedDaysAgo: daysSince(item.pubDate) },
  };
}

function jobBoardConnector(board: JobBoardFeed): JobConnector {
  const buildUrl = (keywords: string): string => {
    const url = new URL(board.feedUrl);
    if (keywords) url.searchParams.set("keywords", keywords);
    return url.toString();
  };
  return {
    providerType: board.providerType,
    name: board.name,
    requiresCredential: false,
    async test() {
      try {
        const xml = await getText(buildUrl(""));
        return /<rss[\s>]/i.test(xml)
          ? { ok: true, message: `${board.name} feed reachable.` }
          : { ok: false, message: `${board.name} did not return a job feed.` };
      } catch (error) {
        return { ok: false, message: safeMessage(error) };
      }
    },
    async fetch(config, query) {
      const configured = String(config.config?.["query"] ?? "").trim();
      const keywords = searchString(query) || configured;
      try {
        const xml = await getText(buildUrl(keywords));
        if (!/<rss[\s>]/i.test(xml)) {
          return { jobs: [], status: "error", message: `${board.name} returned an unexpected response format.` };
        }
        const items = parseRssItems(xml);
        const limit = query.limit ?? config.requestLimit ?? 50;
        const jobs = items
          .map((item) => jobBoardToNormalized(item, board))
          .filter((job): job is NormalizedJob => job !== null)
          .slice(0, limit);
        return { jobs, status: "ok", requested: items.length };
      } catch (error) {
        return { jobs: [], status: "error", message: safeMessage(error) };
      }
    },
  };
}

const scienceCareers = jobBoardConnector({
  providerType: "science-careers",
  name: "Science Careers",
  feedUrl: "https://jobs.sciencecareers.org/jobsrss/",
});

const natureCareers = jobBoardConnector({
  providerType: "nature-careers",
  name: "Nature Careers",
  feedUrl: "https://www.nature.com/naturecareers/jobsrss/",
});

export const FEED_CONNECTORS: Record<string, JobConnector> = {
  teamtailor,
  "science-careers": scienceCareers,
  "nature-careers": natureCareers,
};
