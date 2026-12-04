// ---------------------------------------------------------------------------
// Job-source registry (pure)
// ---------------------------------------------------------------------------
// Describes every job-source provider LGA knows about and whether it is really
// integrated. The UI must only present a provider as available when
// `implemented` is true, and every implemented provider has a connector in
// `src/lib/search/connectors.ts`.
//
// Adding a provider = add a connector in src/lib/search/connectors.ts and one
// entry here. The discovery engine does not need to change.

export type SourceProviderType =
  | "greenhouse"
  | "lever"
  | "adzuna"
  | "rss"
  | "arbetsformedlingen"
  | "ashby"
  | "jobtech-jobstream"
  | "jobtech-links"
  | "remotive"
  | "remoteok"
  | "himalayas"
  | "jobicy"
  | "arbeitnow"
  | "eures"
  | "bundesagentur"
  | "usajobs";

export interface SourceProviderDefinition {
  providerType: SourceProviderType;
  label: string;
  description: string;
  /** True only when a working connector is implemented and wired in. */
  implemented: boolean;
  requiresCredential: boolean;
  /** Non-secret config field the user supplies, when one is needed. */
  configField?: { key: string; label: string; placeholder: string };
  /** Category for grouping in UI */
  category?: "ats" | "aggregator" | "remote" | "government" | "regional";
  /** Whether this source is enabled by default for new workspaces */
  enabledByDefault?: boolean;
}

export const SOURCE_PROVIDERS: readonly SourceProviderDefinition[] = [
  // --- Public ATS Endpoints (no auth needed, just company slugs) ---
  {
    providerType: "greenhouse",
    label: "Greenhouse job boards",
    description: "Public postings from a company's Greenhouse board. Needs the board token, e.g. stripe.",
    implemented: true,
    requiresCredential: false,
    configField: { key: "board", label: "Board token", placeholder: "e.g. stripe" },
    category: "ats",
    enabledByDefault: false,
  },
  {
    providerType: "lever",
    label: "Lever postings",
    description: "Public postings from a company's Lever site. Needs the company slug.",
    implemented: true,
    requiresCredential: false,
    configField: { key: "company", label: "Company slug", placeholder: "e.g. netflix" },
    category: "ats",
    enabledByDefault: false,
  },
  {
    providerType: "ashby",
    label: "Ashby job board",
    description: "Public, listed postings from a company's Ashby job board. Needs the board name.",
    implemented: true,
    requiresCredential: false,
    configField: { key: "board", label: "Board name", placeholder: "e.g. ashby" },
    category: "ats",
    enabledByDefault: false,
  },

  // --- JobTech Dev / Arbetsförmedlingen (Sweden) ---
  {
    providerType: "arbetsformedlingen",
    label: "Arbetsförmedlingen (Platsbanken JobSearch)",
    description: "Swedish public employment service job ads via the JobTech JobSearch API. No key needed.",
    implemented: true,
    requiresCredential: false,
    configField: { key: "region", label: "Region or keyword (optional)", placeholder: "e.g. Stockholm, utvecklare" },
    category: "government",
    enabledByDefault: true,
  },
  {
    providerType: "jobtech-jobstream",
    label: "JobTech JobStream (Real-time)",
    description: "Real-time stream of all new, updated, and removed Platsbanken ads. Keeps local DB synced without polling.",
    implemented: true,
    requiresCredential: false,
    configField: { key: "cursor", label: "Resume cursor (optional)", placeholder: "Auto-managed; leave blank" },
    category: "government",
    enabledByDefault: false,
  },
  {
    providerType: "jobtech-links",
    label: "JobTech Links (External Swedish boards)",
    description: "Indexes ads from external Swedish private job boards. Shorter descriptions, broader reach.",
    implemented: true,
    requiresCredential: false,
    configField: { key: "query", label: "Search query (optional)", placeholder: "e.g. utvecklare" },
    category: "aggregator",
    enabledByDefault: false,
  },

  // --- Remote-Focused Feeds (public JSON, no keys) ---
  {
    providerType: "himalayas",
    label: "Himalayas",
    description: "Clean structured metadata (seniority, timezone restrictions, expiry dates). Best remote data quality.",
    implemented: true,
    requiresCredential: false,
    configField: { key: "query", label: "Search query (optional)", placeholder: "e.g. senior react" },
    category: "remote",
    enabledByDefault: true,
  },
  {
    providerType: "remotive",
    label: "Remotive",
    description: "Public JSON feed for remote jobs. Requires attribution/backlink if displayed publicly.",
    implemented: true,
    requiresCredential: false,
    configField: { key: "query", label: "Search query (optional)", placeholder: "e.g. python" },
    category: "remote",
    enabledByDefault: true,
  },
  {
    providerType: "remoteok",
    label: "RemoteOK",
    description: "Large remote job aggregator. Requires attribution/backlink if displayed publicly.",
    implemented: true,
    requiresCredential: false,
    configField: { key: "query", label: "Search query (optional)", placeholder: "e.g. devops" },
    category: "remote",
    enabledByDefault: true,
  },
  {
    providerType: "jobicy",
    label: "Jobicy",
    description: "Curated remote jobs with clean JSON feed. No key required.",
    implemented: true,
    requiresCredential: false,
    configField: { key: "query", label: "Search query (optional)", placeholder: "e.g. design" },
    category: "remote",
    enabledByDefault: true,
  },

  // --- European / German Aggregators ---
  {
    providerType: "arbeitnow",
    label: "Arbeitnow",
    description: "Free, keyless paginated JSON feed focused on European and German tech/remote roles from multiple ATS.",
    implemented: true,
    requiresCredential: false,
    configField: { key: "query", label: "Search query (optional)", placeholder: "e.g. software engineer" },
    category: "aggregator",
    enabledByDefault: true,
  },

  // --- Regional Government Portals ---
  {
    providerType: "eures",
    label: "EURES (EU 31 countries)",
    description: "European job mobility portal covering 31 countries. Public API, no key needed.",
    implemented: true,
    requiresCredential: false,
    configField: { key: "query", label: "Search query (optional)", placeholder: "e.g. engineer" },
    category: "government",
    enabledByDefault: false,
  },
  {
    providerType: "bundesagentur",
    label: "Bundesagentur für Arbeit (Germany)",
    description: "German federal employment agency. Public header key required (free registration).",
    implemented: true,
    requiresCredential: true,
    configField: { key: "clientId", label: "Client ID (API key)", placeholder: "From bundesagentur.de registration" },
    category: "government",
    enabledByDefault: false,
  },
  {
    providerType: "usajobs",
    label: "USAJOBS (US Federal)",
    description: "US federal government jobs. Free API key via registration at usajobs.gov.",
    implemented: true,
    requiresCredential: true,
    configField: { key: "apiKey", label: "API Key", placeholder: "From usajobs.gov registration" },
    category: "government",
    enabledByDefault: false,
  },

  // --- Generic / Paid ---
  {
    providerType: "adzuna",
    label: "Adzuna job search",
    description: "Adzuna search API. Requires an app ID and key from your Adzuna account.",
    implemented: true,
    requiresCredential: true,
    configField: { key: "country", label: "Country code", placeholder: "e.g. gb, us, de" },
    category: "aggregator",
    enabledByDefault: false,
  },
  {
    providerType: "rss",
    label: "RSS / Atom feed",
    description: "A job feed you have permission to read. Needs the feed URL.",
    implemented: true,
    requiresCredential: false,
    category: "aggregator",
    enabledByDefault: false,
  },
];

// Default enabled sources for new workspaces (keyless, high-quality)
export const DEFAULT_ENABLED_PROVIDERS: SourceProviderType[] = SOURCE_PROVIDERS
  .filter((p) => p.enabledByDefault && p.implemented && !p.requiresCredential)
  .map((p) => p.providerType);

export function getSourceProvider(providerType: string): SourceProviderDefinition | null {
  return SOURCE_PROVIDERS.find((p) => p.providerType === providerType) ?? null;
}

/** Map a provider type to the `JobSourceType` enum stored on `JobSource.kind`. */
export function kindForProvider(providerType: string): "GREENHOUSE" | "LEVER" | "CUSTOM" {
  switch (providerType) {
    case "greenhouse":
      return "GREENHOUSE";
    case "lever":
      return "LEVER";
    default:
      return "CUSTOM";
  }
}
