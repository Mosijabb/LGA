/**
 * Discovery core: run connectors, normalize, deduplicate and ingest jobs.
 *
 * This module is source-agnostic. It:
 *  1. Resolves the enabled connectors for a workspace (or a single source).
 *  2. Fetches jobs per connector, respecting per-run request limits.
 *  3. Computes a content hash and a canonical URL for each job.
 *  4. Deduplicates within the run and against the workspace.
 *  5. Skips postings that match a Job Preferences exclusion (company or title).
 *  6. Ingests new listings and updates `lastSeenAt` for existing ones.
 *  7. Records per-item progress in the search run.
 *
 # Deduplication
 * Jobs are keyed by `(sourceId, externalId)` at the DB level. Every posting
 * also gets a cross-source fingerprint (`contentHash`, see `fingerprint.ts`:
 * company + title core + city, with Swedish/European city aliases). A posting
 * without an external id, or one first seen on another source, is matched on
 * that fingerprint, so re-ingesting it is a no-op and the new source is linked
 * to the existing listing (JobSourceRef) instead of creating a duplicate.
 *
 # Honesty
 * If a connector fails, the run records that source as failed and continues with
 * the others; the run is not silently marked successful. Only when every
 * enabled source succeeds does the run report success (partial is surfaced).
 */
import "server-only";

import { upsertJobSourceRef } from "@/lib/db/repositories/job-source-ref";
import { upsertJobListing } from "@/lib/db/repositories/job-listing";
import { getConnector } from "./connectors";
import { jobFingerprint } from "./fingerprint";
import { canonicalJobKey } from "./pure";
import { estimateCost } from "@/lib/db/money";
import { findExclusion, type SearchPreferences } from "@/lib/matching/preferences";
import type { SearchQueryContext } from "./types";

export interface IngestStats {
  discovered: number;
  newListings: number;
  duplicates: number;
  failed: number;
  /** Postings skipped because they match a Job Preferences exclusion. */
  excluded: number;
}

/**
 * Fetch, dedupe and ingest jobs from the given connectors.
 * Returns per-source results and aggregate stats. Never throws for a single
 * source failure; records the failure in the result.
 */
export interface SourceRunResult {
  sourceId: string;
  providerType: string;
  /** "ok" | "partial" | "error" (as reported by the connector). */
  status: string;
  message?: string;
  /** Postings the connector returned for this source. */
  fetched: number;
  /** New canonical listings created. */
  new: number;
  /** Postings the workspace already had (skipped). */
  duplicates: number;
  /** Postings skipped because they match an excluded company or title keyword. */
  excluded: number;
}

/**
 * Fetch, dedupe and ingest jobs from the given connectors.
 * Returns per-source results and aggregate stats. Never throws for a single
 * source failure; records the failure in the result. Calls `onItem` after every
 * source so callers can persist live per-source progress.
 */
export async function runDiscovery(input: {
  workspaceId: string;
  runId: string;
  /**
   * `id` is the connection id (reported back in results). `jobSourceId` is the
   * `JobSource` row that listings reference (FK). It must be resolved by the
   * caller, e.g. via `ensureJobSourceForConnection`.
   */
  sources: Array<{
    id: string;
    jobSourceId: string;
    providerType: string;
    endpoint?: string | null;
    config?: unknown;
    secret?: string | null;
    requestLimit?: number;
  }>;
  query: SearchQueryContext;
  /** Job Preferences exclusions: matching postings are not ingested. */
  exclusions?: Pick<SearchPreferences, "excludedCompanies" | "excludedKeywords">;
  onItem?: (update: {
    total: number;
    processed: number;
    failed: number;
    results: SourceRunResult[];
  }) => void | Promise<void>;
}): Promise<{ results: SourceRunResult[]; stats: IngestStats }> {
  const results: SourceRunResult[] = [];
  let discovered = 0;
  let newListings = 0;
  let duplicates = 0;
  let failed = 0;
  let processed = 0;
  let excluded = 0;
  const exclusions = input.exclusions ?? { excludedCompanies: [], excludedKeywords: [] };

  for (const source of input.sources) {
    const connector = getConnector(source.providerType);
    if (!connector) {
      results.push({ sourceId: source.id, providerType: source.providerType, status: "error", message: `Unknown connector "${source.providerType}".`, fetched: 0, new: 0, duplicates: 0, excluded: 0 });
      failed += 1;
      processed += 1;
      await input.onItem?.({ total: input.sources.length, processed, failed, results: [...results] });
      continue;
    }

    let fetched = 0;
    let sourceNew = 0;
    let sourceDuplicates = 0;
    let sourceExcluded = 0;
    try {
      const outcome = await connector.fetch(
        {
          providerType: source.providerType,
          endpoint: source.endpoint ?? undefined,
          config: (source.config ?? {}) as Record<string, unknown>,
          secret: source.secret ?? null,
          requestLimit: source.requestLimit,
        },
        input.query
      );

      for (const job of outcome.jobs) {
        const key = canonicalJobKey(job);
        const contentHash = jobFingerprint(job);
        fetched += 1;
        discovered += 1;

        // Job Preferences exclusions: never ingest an excluded company or title.
        if (findExclusion(job, exclusions)) {
          excluded += 1;
          sourceExcluded += 1;
          continue;
        }

        // Try to upsert the job listing (idempotent on sourceId+externalId).
        // If the job already exists from another source, we get the existing listing
        // and still link this source to it via JobSourceRef.
        const upsertResult = await upsertJobListing(
          input.workspaceId,
          source.jobSourceId,
          {
            sourceId: source.jobSourceId,
            externalId: job.externalId ?? null,
            sourceUrl: job.sourceUrl || key,
            title: job.title,
            company: job.company,
            location: job.location ?? null,
            employmentType: job.employmentType ?? null,
            salaryRaw: job.salaryRaw ?? null,
            salaryMin: job.salaryMin != null ? Number(job.salaryMin) : null,
            salaryMax: job.salaryMax != null ? Number(job.salaryMax) : null,
            currency: job.currency ?? null,
            isRemote: job.isRemote ?? null,
            contentHash,
            rawPayload: (job.raw ?? {}) as Record<string, unknown>,
            status: "NEW",
          }
        );

        if (!upsertResult.ok) {
          throw upsertResult.error;
        }

        const { listing, created } = upsertResult.data;

        // Always create/update a JobSourceRef linking this source to the job.
        // This preserves provenance even when the job already existed.
        const refResult = await upsertJobSourceRef({
          workspaceId: input.workspaceId,
          jobId: listing.id,
          sourceId: source.jobSourceId,
          externalId: job.externalId ?? null,
          // This source's own link (after a cross-source match the listing keeps the first source's URL).
          url: job.sourceUrl || listing.sourceUrl,
          rawPayload: (job.raw ?? {}) as Record<string, unknown>,
        });

        if (!refResult.ok) {
          throw refResult.error;
        }

        if (created) {
          newListings += 1;
          sourceNew += 1;
        } else {
          duplicates += 1;
          sourceDuplicates += 1;
        }
      }

      results.push({
        sourceId: source.id,
        providerType: source.providerType,
        status: outcome.status,
        message: outcome.message,
        fetched,
        new: sourceNew,
        duplicates: sourceDuplicates,
        excluded: sourceExcluded,
      });
      if (outcome.status === "error") failed += 1;
    } catch {
      failed += 1;
      results.push({
        sourceId: source.id,
        providerType: source.providerType,
        status: "error",
        message: "Discovery failed for this source.",
        fetched,
        new: sourceNew,
        duplicates: sourceDuplicates,
        excluded: sourceExcluded,
      });
    } finally {
      processed += 1;
      await input.onItem?.({ total: input.sources.length, processed, failed, results: [...results] });
    }
  }

  return { results, stats: { discovered, newListings, duplicates, failed, excluded } };
}

/** Simple cost accounting note for a discovery run (no LLM cost; kept for symmetry). */
export function discoveryRunCost(_tokens: { prompt?: number; completion?: number }) {
  return estimateCost({});
}
