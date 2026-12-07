// ---------------------------------------------------------------------------
// Application preparation (Ready to Apply)
// ---------------------------------------------------------------------------
// For a job that meets the workspace's fit threshold, generates a tailored CV and
// cover letter and records them against an Application. The application only
// becomes READY_TO_APPLY when BOTH documents were written, and every write runs
// in one transaction: a failure leaves no partial application behind.
//
// Nothing is submitted. Submission is a later, user-controlled step.
import "server-only";

import { prisma } from "@/lib/db/prisma";
import { appErrors } from "@/lib/errors/app-error";
import { logger } from "@/lib/logger";
import { getMasterCvContent } from "@/lib/db/repositories/profile";
import { getOrCreateWorkspaceSettings } from "@/lib/db/repositories/workspace-settings";
import { generateCoverLetter, generateTailoredCv, type GeneratedDocument } from "./generate-documents";
import type { Prisma } from "@prisma/client";

export interface PrepareResult {
  applicationId: string;
  fitScore: number;
  minFitScore: number;
  documents: Array<{ kind: GeneratedDocument["kind"]; version: number; id: string }>;
}

/**
 * Prepare a job's application. Throws a validation AppError when the job has no
 * assessment or does not meet the threshold, so no record is created for an
 * ineligible job.
 */
export async function prepareApplicationForJob(input: {
  workspaceId: string;
  jobId: string;
  actorUserId: string | null;
}): Promise<PrepareResult> {
  const job = await prisma.jobListing.findFirst({
    where: { id: input.jobId, workspaceId: input.workspaceId },
  });
  if (!job) throw appErrors.notFound("Job not found.");

  const settings = await getOrCreateWorkspaceSettings(input.workspaceId);
  if (!settings.ok) throw settings.error;
  const minFitScore = settings.data.minFitScore;

  const assessment = await prisma.matchAnalysis.findFirst({
    where: { jobId: job.id, workspaceId: input.workspaceId },
  });
  if (!assessment) {
    throw appErrors.validation("Assess this job's fit before preparing an application.");
  }
  if (assessment.score < minFitScore) {
    throw appErrors.validation(
      `Fit score ${assessment.score} is below your minimum of ${minFitScore}. Lower the threshold in Settings to prepare this job.`
    );
  }

  const masterResult = await getMasterCvContent(input.workspaceId);
  if (!masterResult.ok) throw masterResult.error;
  if (!masterResult.data) {
    throw appErrors.validation("Create your Master CV before preparing applications.");
  }

  const generationInput = {
    masterContent: masterResult.data.content,
    candidateName: null,
    candidateContact: null,
    job: {
      title: job.title,
      company: job.company,
      description: readDescription(job.rawPayload),
      requirements: readStringArray(job.rawPayload, "requirements"),
      location: job.location,
    },
  };

  // Generation is pure and runs before any write, so a generation error leaves
  // the database untouched.
  const cv = generateTailoredCv(generationInput);
  const letter = generateCoverLetter(generationInput);

  return writeReadyApplication({
    workspaceId: input.workspaceId,
    job,
    fitScore: assessment.score,
    minFitScore,
    actorUserId: input.actorUserId,
    documents: [cv, letter],
  });
}

/**
 * Write the application and its document versions in ONE transaction. Only a
 * fully committed transaction produces a READY_TO_APPLY application.
 */
async function writeReadyApplication(input: {
  workspaceId: string;
  job: { id: string; sourceUrl: string; currency: string | null; location: string | null; isRemote: boolean | null };
  fitScore: number;
  minFitScore: number;
  actorUserId: string | null;
  documents: GeneratedDocument[];
}): Promise<PrepareResult> {
  const { workspaceId, job, fitScore, minFitScore, actorUserId, documents } = input;
  try {
    return await prisma.$transaction(async (tx) => {
      const existing = await tx.application.findFirst({ where: { workspaceId, jobId: job.id } });
      const application = existing
        ? await tx.application.update({
            where: { id: existing.id },
            data: { status: "READY_TO_APPLY", lastActivityAt: new Date(), sourceUrl: job.sourceUrl },
          })
        : await tx.application.create({
            data: {
              workspaceId,
              jobId: job.id,
              status: "READY_TO_APPLY",
              sourceUrl: job.sourceUrl,
              currency: job.currency,
              location: job.location,
              remote: job.isRemote,
            },
          });

      if (existing?.status !== "READY_TO_APPLY") {
        await tx.applicationEvent.create({
          data: {
            workspaceId,
            applicationId: application.id,
            fromStatus: existing?.status ?? null,
            toStatus: "READY_TO_APPLY",
            note: `Prepared with fit score ${fitScore}`,
            actorUserId,
          },
        });
      }

      const written: PrepareResult["documents"] = [];
      for (const doc of documents) {
        const version = await nextDocumentVersion(tx, application.id, doc.kind);
        const row = await tx.applicationDocument.create({
          data: {
            workspaceId,
            applicationId: application.id,
            kind: doc.kind,
            version,
            title: doc.title,
            format: doc.format,
            content: doc.content,
          },
          select: { id: true, version: true },
        });
        written.push({ kind: doc.kind, version: row.version, id: row.id });
      }

      logger.info("application.prepared", { applicationId: application.id, jobId: job.id, fitScore });
      return { applicationId: application.id, fitScore, minFitScore, documents: written };
    });
  } catch (error) {
    logger.error("application.prepare_failed", {
      jobId: job.id,
      errorName: error instanceof Error ? error.name : "unknown",
    });
    throw appErrors.internal(error);
  }
}

/** Next immutable version number for a document kind on an application. */
async function nextDocumentVersion(
  tx: Prisma.TransactionClient,
  applicationId: string,
  kind: string
): Promise<number> {
  const last = await tx.applicationDocument.findFirst({
    where: { applicationId, kind },
    orderBy: { version: "desc" },
    select: { version: true },
  });
  return (last?.version ?? 0) + 1;
}

function readDescription(raw: unknown): string {
  const record = raw && typeof raw === "object" && !Array.isArray(raw) ? (raw as Record<string, unknown>) : {};
  return typeof record.description === "string" ? record.description : "";
}

function readStringArray(raw: unknown, key: string): string[] {
  const record = raw && typeof raw === "object" && !Array.isArray(raw) ? (raw as Record<string, unknown>) : {};
  const value = record[key];
  return Array.isArray(value) ? value.filter((v): v is string => typeof v === "string") : [];
}


