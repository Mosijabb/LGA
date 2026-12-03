/**
 * Job-source connector contract.
 *
 * A connector is a pluggable adapter that knows how to talk to ONE source
 * (Greenhouse, Lever, Adzuna, an RSS feed, or a custom URL). The discovery core
 * (see `discover.ts`) is source-agnostic: it calls `fetchJobs`, normalizes every
 * result into a canonical `NormalizedJob`, deduplicates and matches it.
 *
 # Safety & fairness
 * - Respect the provider's terms; only public/registered APIs are used. No
 *   scraping of sites that prohibit it.
 * - Respect `requestLimit` per run to avoid burning someone's API quota.
 * - Never fabricate results: a connector returns only what the source returned.
 */

export interface JobSourceConfig {
  /** Provider key, e.g. "greenhouse". */
  providerType: string;
  /** Endpoint template or base URL. */
  endpoint?: string;
  /** Provider-specific non-secret config (e.g. board tokens, query params). */
  config?: Record<string, unknown>;
  /** Optional secret injected by the caller from encrypted storage. */
  secret?: string | null;
  /** Max records to request in a single run. */
  requestLimit?: number;
}

export interface NormalizedJob {
  /** Stable per-source identifier (or a hash of the canonical URL). */
  externalId: string | null;
  /** Canonical URL of the job posting (for provenance & open). */
  sourceUrl: string;
  title: string;
  company: string;
  location: string | null;
  employmentType: string | null;
  salaryRaw: string | null;
  salaryMin: number | null;
  salaryMax: number | null;
  currency: string | null;
  isRemote: boolean | null;
  description: string;
  requirements: string[];
  responsibilities: string[];
  /** Extra raw fields preserved for reprocessing. */
  raw: Record<string, unknown>;
}

export interface FetchResult {
  jobs: NormalizedJob[];
  /** Human-readable status of this source for this run. */
  status: "ok" | "partial" | "error";
  /** A short, safe message (never includes secrets or raw provider bodies). */
  message?: string;
  /** Number of records requested (if known). */
  requested?: number;
}

export interface JobConnector {
  readonly providerType: string;
  /** Human-readable connector name. */
  readonly name: string;
  /** Whether credentials are required to use this connector. */
  readonly requiresCredential: boolean;
  /** Test connectivity without fetching jobs. */
  test(config: JobSourceConfig): Promise<{ ok: boolean; message: string }>;
  /** Fetch jobs for the given query/filter context. */
  fetch(config: JobSourceConfig, query: SearchQueryContext): Promise<FetchResult>;
}

/** Filters supplied to a connector by a search profile. */
export interface SearchQueryContext {
  query?: string | null;
  keywords?: string[];
  companies?: string[];
  locations?: string[];
  countries?: string[];
  remote?: "REMOTE" | "HYBRID" | "ON_SITE" | "ANY";
  employmentTypes?: string[];
  seniority?: string | null;
  minSalary?: number | null;
  maxSalary?: number | null;
  currency?: string | null;
  publicationDays?: number;
  visaSponsorship?: boolean | null;
  limit?: number;
}
