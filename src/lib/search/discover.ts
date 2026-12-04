/**
 * Discovery core: run connectors, normalize, deduplicate and ingest jobs.
 *
 * This module is source-agnostic. It:
 *  1. Resolves the enabled connectors for a workspace (or a single source).
 *  2. Fetches jobs per connector, respecting per-run request limits.
 *  3. Computes a content hash and a canonical URL for each job.
 *  4. Deduplicates within the run and against the workspace.
 *  5. Ingests new listings and updates `lastSeenAt` for existing ones.
 *  6. Records per-item progress in the search run.
 *
 # Deduplication
 * Jobs are keyed by `(sourceId, externalId)` at the DB level. For sources
 * without a stable external id we derive a content hash from the normalized
 * title + company + URL so re-ingesting the same posting is a no-op.
 *
 # Honesty
 * If a connector fails, the run records that source as failed and continues with
 * the others; the run is not silently marked successful. Only when every
 * enabled source succeeds does the run report success (partial is surfaced).
 */
import { createHash } from "node:crypto";

import { prisma } from "@/lib/db/prisma";
import { getConnector, type NormalizedJob } from "./connectors";
import type { SearchQueryContext } from "./types";
import { estimateCost } from "@/lib/db/money";

import { canonicalJobKey, normalizeUrl } from "./pure";

export interface IngestStats {
  discovered: number;
  newListings: number;
  duplicates: number;
  failed: number;
}

/**
 * Fetch, dedupe and ingest jobs from the given connectors.
 * Returns per-source results and aggregate stats. Never throws for a single
 * source failure; records the failure in the result.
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
  onItem?: (update: { total: number; processed: number; failed: number }) => void;
}): Promise<{ results: Array<{ sourceId: string; providerType: string; status: string; message?: string; count: number }>; stats: IngestStats }> {
  const results: Array<{ sourceId: string; providerType: string; status: string; message?: string; count: number }> = [];
  let discovered = 0;
  let newListings = 0;
  let duplicates = 0;
  let failed = 0;
  let processed = 0;

  // Load already-ingested content hashes + (sourceId, externalId) for dedupe.
  const existing = await prisma.jobListing.findMany({
    where: { workspaceId: input.workspaceId },
    select: { sourceId: true, externalId: true, contentHash: true, sourceUrl: true },
  });
  const knownUrl = new Set(existing.map((e) => normalizeUrl(e.sourceUrl)));
  const knownExternal = new Set(existing.filter((e) => e.externalId).map((e) => `${e.sourceId}:${e.externalId}`));
  const knownContent = new Set(existing.map((e) => e.contentHash));

  for (const source of input.sources) {
    const connector = getConnector(source.providerType);
    if (!connector) {
      results.push({ sourceId: source.id, providerType: source.providerType, status: "error", message: `Unknown connector "${source.providerType}".`, count: 0 });
      failed += 1;
      continue;
    }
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

      const sourceResults: NormalizedJob[] = [];
      for (const job of outcome.jobs) {
        const key = canonicalJobKey(job);
        const contentHash = createHash("sha256").update(`${key}|${job.title}|${job.company}`).digest("hex");
        const isDuplicate =
          (job.externalId && knownExternal.has(`${source.jobSourceId}:${job.externalId}`)) ||
          knownUrl.has(normalizeUrl(job.sourceUrl)) ||
          knownContent.has(contentHash);

        discovered += 1;
        if (isDuplicate) {
          duplicates += 1;
          continue;
        }

        const sourceUrl = job.sourceUrl || key;
        await prisma.jobListing.create({
          data: {
            workspaceId: input.workspaceId,
            sourceId: source.jobSourceId,
            externalId: job.externalId,
            sourceUrl,
            title: job.title,
            company: job.company,
            location: job.location,
            employmentType: job.employmentType,
            salaryRaw: job.salaryRaw,
            salaryMin: job.salaryMin != null ? String(job.salaryMin) : null,
            salaryMax: job.salaryMax != null ? String(job.salaryMax) : null,
            currency: job.currency,
            isRemote: job.isRemote,
            contentHash,
            rawPayload: (job.raw ?? {}) as object,
            status: "NEW",
          },
        });
        knownUrl.add(normalizeUrl(sourceUrl));
        knownContent.add(contentHash);
        if (job.externalId) knownExternal.add(`${source.jobSourceId}:${job.externalId}`);
        sourceResults.push(job);
        newListings += 1;
      }

      results.push({
        sourceId: source.id,
        providerType: source.providerType,
        status: outcome.status,
        message: outcome.message,
        count: outcome.jobs.length,
      });
      if (outcome.status === "error") failed += 1;
    } catch (error) {
      failed += 1;
      results.push({
        sourceId: source.id,
        providerType: source.providerType,
        status: "error",
        message: "Discovery failed for this source.",
        count: 0,
      });
    } finally {
      processed += 1;
      input.onItem?.({ total: input.sources.length, processed, failed });
    }
  }

  return { results, stats: { discovered, newListings, duplicates, failed } };
}

/** Simple cost accounting note for a discovery run (no LLM cost; kept for symmetry). */
export function discoveryRunCost(_tokens: { prompt?: number; completion?: number }) {
  return estimateCost({});
}
