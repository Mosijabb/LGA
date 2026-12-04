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

export type SourceProviderType = "greenhouse" | "lever" | "adzuna" | "rss" | "arbetsformedlingen" | "ashby";

export interface SourceProviderDefinition {
  providerType: SourceProviderType;
  label: string;
  description: string;
  /** True only when a working connector is implemented and wired in. */
  implemented: boolean;
  requiresCredential: boolean;
  /** Non-secret config field the user supplies, when one is needed. */
  configField?: { key: string; label: string; placeholder: string };
}

export const SOURCE_PROVIDERS: readonly SourceProviderDefinition[] = [
  {
    providerType: "greenhouse",
    label: "Greenhouse job boards",
    description: "Public postings from a company's Greenhouse board. Needs the board token, e.g. stripe.",
    implemented: true,
    requiresCredential: false,
    configField: { key: "board", label: "Board token", placeholder: "e.g. stripe" },
  },
  {
    providerType: "lever",
    label: "Lever postings",
    description: "Public postings from a company's Lever site. Needs the company slug.",
    implemented: true,
    requiresCredential: false,
    configField: { key: "company", label: "Company slug", placeholder: "e.g. netflix" },
  },
  {
    providerType: "adzuna",
    label: "Adzuna job search",
    description: "Adzuna search API. Requires an app ID and key from your Adzuna account.",
    implemented: true,
    requiresCredential: true,
    configField: { key: "country", label: "Country code", placeholder: "e.g. gb, us, de" },
  },
  {
    providerType: "rss",
    label: "RSS / Atom feed",
    description: "A job feed you have permission to read. Needs the feed URL.",
    implemented: true,
    requiresCredential: false,
  },
  {
    providerType: "arbetsformedlingen",
    label: "Arbetsförmedlingen (Platsbanken)",
    description: "Swedish public employment service job ads via the JobTech JobSearch API. No key needed.",
    implemented: true,
    requiresCredential: false,
    configField: { key: "region", label: "Region or keyword (optional)", placeholder: "e.g. Stockholm, utvecklare" },
  },
  {
    providerType: "ashby",
    label: "Ashby job board",
    description: "Public, listed postings from a company's Ashby job board. Needs the board name.",
    implemented: true,
    requiresCredential: false,
    configField: { key: "board", label: "Board name", placeholder: "e.g. ashby" },
  },
];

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

