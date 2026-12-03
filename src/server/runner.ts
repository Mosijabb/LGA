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
import { prisma } from "@/lib/db/prisma";
import { runDiscovery } from "@/lib/search/discover";
import { decryptSecret } from "@/lib/security/crypto";
import { masterCvToProfile, jobListingToInput } from "@/lib/matching/mappers";
import { scoreMatch, DEFAULT_WEIGHTS } from "@/lib/matching/engine";
import { saveMatchAnalysis, getMasterCv } from "@/lib/db/repositories/profile";
import { logger } from "@/lib/logger";

export async function executeDiscoveryRun(input: {
  workspaceId: string;
  runId: string;
  profileId?: string | null;
  sourceIds?: string[];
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
      }))
    );

    const masterCv = await getMasterCv(input.workspaceId);

    const { results, stats } = await runDiscovery({
      workspaceId: input.workspaceId,
      runId: input.runId,
      sources: withSecrets.map((s) => ({
        id: s.id,
        providerType: s.providerType,
        endpoint: s.endpoint ?? undefined,
        config: (s.config ?? {}) as Record<string, unknown>,
        secret: s.secret,
        requestLimit: s.requestLimit,
      })),
      query: {
        query: profile?.query ?? null,
        keywords: profile?.keywords ?? [],
        companies: profile?.companies ?? [],
        locations: profile?.locations ?? [],
        countries: profile?.countries ?? [],
        remote: (profile?.remote ?? "ANY") as "REMOTE" | "HYBRID" | "ON_SITE" | "ANY",
        employmentTypes: (profile?.employmentTypes ?? []) as string[],
        seniority: profile?.seniority ?? null,
        minSalary: profile?.minSalary ? Number(profile.minSalary) : null,
        maxSalary: profile?.maxSalary ? Number(profile.maxSalary) : null,
        currency: profile?.salaryCurrency ?? null,
        publicationDays: profile?.publicationDays ?? 30,
        visaSponsorship: profile?.visaSponsorship ?? null,
        limit: 50,
      },
    });

    // Match the newly ingested jobs.
    let matched = 0;
    let saved = 0;
    if (masterCv) {
      const profileInput = masterCvToProfile(masterCv, null);
      const newJobs = await prisma.jobListing.findMany({
        where: { workspaceId: input.workspaceId, matches: { none: {} } },
        take: 200,
        orderBy: { firstSeenAt: "desc" },
      });
      for (const job of newJobs) {
        const jobInput = jobListingToInput(job);
        const result = scoreMatch(profileInput, jobInput, DEFAULT_WEIGHTS);
        await saveMatchAnalysis({
          workspaceId: input.workspaceId,
          jobId: job.id,
          profileId: masterCv.id,
          result: {
            score: result.score,
            band: result.band,
            breakdown: result.breakdown,
            reasons: result.reasons,
            matched: result.matched,
            missing: result.missing,
            concerns: result.concerns,
            dimensions: result.dimensions,
            weights: result.weights,
          },
        });
        matched += 1;
        if (result.score >= 60) saved += 1;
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
        sourceResults: results as object,
        finishedAt: new Date(),
      },
    });

    logger.info("discovery.run_finished", { runId: input.runId, ...stats, matched, saved });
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
