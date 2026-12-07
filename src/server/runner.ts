/**
 * Background orchestration for a discovery run: fetch -> ingest -> match -> save.
 *
 * This is the concrete "agent" loop for job discovery. It reuses the source
 * connector and the deterministic matching engine. It is safe to run in a
 * longer-lived process (local Node) and can be driven by a queue worker on
 * serverless platforms; the HTTP route starts it and records the run id.
 *
 * Matching is deterministic (no AI required), so a discovery run works without an
 * API key. An optional semantic pass can be added later.
 */
import "server-only";

import { prisma } from "@/lib/db/prisma";
import { runDiscovery } from "@/lib/search/discover";
import { decryptSecret } from "@/lib/security/crypto";
import { getMasterCv } from "@/lib/db/repositories/profile";
import { logger } from "@/lib/logger";
import { ensureJobSourceForConnection } from "@/features/job-discovery/source-sync";
import { assessJobFit } from "@/features/job-discovery/assess-job";
import { prepareApplicationForJob } from "@/features/applications/prepare-application";
import { meetsFitThreshold } from "@/features/applications/threshold";
import {
  DEFAULT_MIN_FIT_SCORE,
  getOrCreateWorkspaceSettings,
} from "@/lib/db/repositories/workspace-settings";
import { findExclusion, toSearchPreferences } from "@/lib/matching/preferences";

export async function executeDiscoveryRun(input: {
  workspaceId: string;
  runId: string;
  profileId?: string | null;
  sourceIds?: string[];
  /** Ad-hoc search terms for this run only; override the profile when present. */
  adHoc?: {
    query: string | null;
    keywords: string[];
    locations: string[];
    remote: "REMOTE" | "HYBRID" | "ON_SITE" | "ANY" | null;
    employmentTypes: string[];
  } | null;
}) {
  await prisma.searchRun.update({ where: { id: input.runId }, data: { status: "RUNNING", startedAt: new Date() } });

  try {
    const profile = input.profileId
      ? await prisma.jobSearchProfile.findFirst({ where: { id: input.profileId, workspaceId: input.workspaceId } })
      : null;

    let sources = await prisma.integrationConnection.findMany({
      where: { workspaceId: input.workspaceId, enabled: true },
    });
    if (input.sourceIds?.length) {
      sources = sources.filter((s) => input.sourceIds!.includes(s.id));
    }

    const withSecrets = await Promise.all(
      sources.map(async (s) => ({
        ...s,
        secret: s.secretCiphertext ? decryptSecret(s.secretCiphertext) : null,
        // Listings reference a JobSource row, not the connection (FK).
        jobSourceId: await ensureJobSourceForConnection({
          workspaceId: input.workspaceId,
          providerType: s.providerType,
          connectionName: s.name,
          config: (s.config ?? {}) as Record<string, unknown>,
          enabled: s.enabled,
        }),
      }))
    );

    const masterCvResult = await getMasterCv(input.workspaceId);
    if (!masterCvResult.ok) {
      logger.error("discovery.master_cv_error", {
        runId: input.runId,
        code: masterCvResult.error.code,
      });
    }
    const masterCv = masterCvResult.ok ? masterCvResult.data : null;

    // Job Preferences: the fit threshold, and the exclusions discovery and
    // automatic preparation apply.
    const settingsResult = await getOrCreateWorkspaceSettings(input.workspaceId);
    const minFitScore = settingsResult.ok ? settingsResult.data.minFitScore : DEFAULT_MIN_FIT_SCORE;
    const preferences = toSearchPreferences(settingsResult.ok ? settingsResult.data : null);

    const { results, stats } = await runDiscovery({
      workspaceId: input.workspaceId,
      runId: input.runId,
      sources: withSecrets.map((s) => ({
        id: s.id,
        jobSourceId: s.jobSourceId,
        providerType: s.providerType,
        endpoint: s.endpoint ?? undefined,
        config: (s.config ?? {}) as Record<string, unknown>,
        secret: s.secret,
        requestLimit: s.requestLimit,
      })),
      query: {
        query: input.adHoc?.query ?? profile?.query ?? null,
        keywords: input.adHoc?.keywords?.length ? input.adHoc.keywords : (profile?.keywords ?? []),
        companies: profile?.companies ?? [],
        locations: input.adHoc?.locations?.length ? input.adHoc.locations : (profile?.locations ?? []),
        countries: profile?.countries ?? [],
        remote: (input.adHoc?.remote ?? profile?.remote ?? "ANY") as "REMOTE" | "HYBRID" | "ON_SITE" | "ANY",
        employmentTypes: (input.adHoc?.employmentTypes?.length ? input.adHoc.employmentTypes : (profile?.employmentTypes ?? [])) as string[],
        seniority: profile?.seniority ?? null,
        minSalary: profile?.minSalary ? Number(profile.minSalary) : null,
        maxSalary: profile?.maxSalary ? Number(profile.maxSalary) : null,
        currency: profile?.salaryCurrency ?? null,
        publicationDays: profile?.publicationDays ?? 30,
        visaSponsorship: profile?.visaSponsorship ?? null,
        limit: 50,
      },
      exclusions: preferences,
      // Persist live per-source progress so the client can poll it (and so a run
      // that outlives the request stays observable / resumable).
      onItem: async (update) => {
        await prisma.searchRun.update({
          where: { id: input.runId },
          data: {
            totalItems: update.total,
            processedItems: update.processed,
            failedItems: update.failed,
            sourceResults: { sources: update.results } as object,
          },
        });
      },
    });

    // Assess every job that has no fit assessment yet, then prepare the ones that
    // meet the workspace threshold. Assessment is deterministic and needs no AI key.
    // A job that matches an exclusion (already stored before the exclusion was
    // added) is assessed but never prepared automatically.
    let matched = 0;
    let saved = 0;
    let prepared = 0;
    if (masterCv) {
      const newJobs = await prisma.jobListing.findMany({
        where: { workspaceId: input.workspaceId, matches: { none: {} } },
        take: 200,
        orderBy: { firstSeenAt: "desc" },
        select: { id: true, title: true, company: true },
      });
      for (const job of newJobs) {
        const assessment = await assessJobFit({ workspaceId: input.workspaceId, jobId: job.id, preferences });
        matched += 1;
        if (meetsFitThreshold(assessment.score, minFitScore) && !findExclusion(job, preferences)) {
          saved += 1;
          // Preparation failures are recorded per job and never abort the run.
          const outcome = await prepareApplicationForJob({
            workspaceId: input.workspaceId,
            jobId: job.id,
            actorUserId: null,
          }).then(
            () => true,
            (error: unknown) => {
              logger.error("discovery.prepare_failed", {
                runId: input.runId,
                jobId: job.id,
                errorName: error instanceof Error ? error.name : "unknown",
              });
              return false;
            }
          );
          if (outcome) prepared += 1;
        }
      }
    }

    await prisma.searchRun.update({
      where: { id: input.runId },
      data: {
        status: stats.failed > 0 && stats.newListings === 0 ? "FAILED" : "SUCCEEDED",
        discovered: stats.discovered,
        newListings: stats.newListings,
        matched,
        saved,
        processedItems: results.length,
        failedItems: stats.failed,
        sourceResults: { sources: results, prepared, excluded: stats.excluded } as object,
        finishedAt: new Date(),
      },
    });

    logger.info("discovery.run_finished", { runId: input.runId, ...stats, matched, saved, prepared });
  } catch (error) {
    logger.error("discovery.run_failed", { runId: input.runId, error: String(error) });
    await prisma.searchRun.update({
      where: { id: input.runId },
      data: {
        status: "FAILED",
        failureKind: "UNKNOWN",
        errorSummary: "The discovery run failed. See agent logs for details.",
        finishedAt: new Date(),
      },
    });
    throw error;
  }
}
