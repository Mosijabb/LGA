// ---------------------------------------------------------------------------
// Applications (applicant tracking CRM) repository
// ---------------------------------------------------------------------------
// Applications move through a lifecycle; every transition is appended to
// `ApplicationEvent` so the CRM can show a full, ordered history.
import "server-only";

import { prisma } from "@/lib/db/prisma";
import { toDbError } from "@/lib/db/errors";
import { Decimal } from "@prisma/client/runtime/library";
import type { ApplicationStatus } from "@prisma/client";

export async function createApplication(input: {
  workspaceId: string;
  jobId: string;
  status?: ApplicationStatus;
  note?: string | null;
  sourceUrl?: string | null;
  salaryMin?: string | null;
  salaryMax?: string | null;
  currency?: string | null;
  actorUserId?: string | null;
}) {
  try {
    const application = await prisma.application.create({
      data: {
        workspaceId: input.workspaceId,
        jobId: input.jobId,
        status: input.status ?? "DISCOVERED",
        note: input.note ?? null,
        sourceUrl: input.sourceUrl ?? null,
        salaryMin: input.salaryMin != null ? new Decimal(input.salaryMin) : null,
        salaryMax: input.salaryMax != null ? new Decimal(input.salaryMax) : null,
        currency: input.currency ?? null,
      },
    });
    await recordEvent({
      workspaceId: input.workspaceId,
      applicationId: application.id,
      toStatus: application.status,
      note: input.note ?? null,
      actorUserId: input.actorUserId ?? null,
    });
    return application;
  } catch (error) {
    throw toDbError(error, { operation: "createApplication" });
  }
}

export async function updateApplicationStatus(input: {
  workspaceId: string;
  applicationId: string;
  toStatus: ApplicationStatus;
  note?: string | null;
  actorUserId?: string | null;
}) {
  try {
    const current = await prisma.application.findUnique({ where: { id: input.applicationId, workspaceId: input.workspaceId } });
    if (!current) {
      throw toDbError(new Error("Application not found"), { operation: "updateApplicationStatus" });
    }
    const updated = await prisma.application.update({
      where: { id: input.applicationId },
      data: {
        status: input.toStatus,
        note: input.note ?? current.note,
        lastActivityAt: new Date(),
        appliedAt: input.toStatus === "APPLIED" && !current.appliedAt ? new Date() : current.appliedAt,
      },
    });
    await recordEvent({
      workspaceId: input.workspaceId,
      applicationId: input.applicationId,
      fromStatus: current.status,
      toStatus: input.toStatus,
      note: input.note ?? null,
      actorUserId: input.actorUserId ?? null,
    });
    return updated;
  } catch (error) {
    throw toDbError(error, { operation: "updateApplicationStatus" });
  }
}

export async function updateApplication(input: {
  workspaceId: string;
  applicationId: string;
  patch: Record<string, unknown>;
}) {
  try {
    return await prisma.application.update({
      where: { id: input.applicationId, workspaceId: input.workspaceId },
      data: { lastActivityAt: new Date(), ...(input.patch as object) },
    });
  } catch (error) {
    throw toDbError(error, { operation: "updateApplication" });
  }
}

export async function getApplication(workspaceId: string, applicationId: string) {
  try {
    return await prisma.application.findFirst({
      where: { id: applicationId, workspaceId },
      include: {
        job: true,
        events: { orderBy: { createdAt: "asc" } },
        documents: { orderBy: { createdAt: "desc" } },
        followUps: { orderBy: { dueAt: "asc" } },
      },
    });
  } catch (error) {
    throw toDbError(error, { operation: "getApplication" });
  }
}

export async function listApplications(
  workspaceId: string,
  options: { status?: ApplicationStatus | ApplicationStatus[]; search?: string; limit?: number } = {}
) {
  try {
    const where: Record<string, unknown> = { workspaceId };
    if (options.status) {
      where.status = Array.isArray(options.status) ? { in: options.status } : options.status;
    }
    if (options.search) {
      where.OR = [
        { job: { title: { contains: options.search, mode: "insensitive" } } },
        { job: { company: { contains: options.search, mode: "insensitive" } } },
      ];
    }
    return await prisma.application.findMany({
      where,
      include: { job: true },
      orderBy: { updatedAt: "desc" },
      take: options.limit ?? 200,
    });
  } catch (error) {
    throw toDbError(error, { operation: "listApplications" });
  }
}

export async function listEvents(workspaceId: string, applicationId: string) {
  try {
    return await prisma.applicationEvent.findMany({
      where: { workspaceId, applicationId },
      orderBy: { createdAt: "asc" },
    });
  } catch (error) {
    throw toDbError(error, { operation: "listEvents" });
  }
}

export async function addFollowUp(input: {
  workspaceId: string;
  applicationId: string;
  dueAt: Date | string;
  kind: string;
  note?: string | null;
}) {
  try {
    return await prisma.followUp.create({
      data: {
        workspaceId: input.workspaceId,
        applicationId: input.applicationId,
        dueAt: new Date(input.dueAt),
        kind: input.kind,
        note: input.note ?? null,
      },
    });
  } catch (error) {
    throw toDbError(error, { operation: "addFollowUp" });
  }
}

export async function completeFollowUp(workspaceId: string, id: string) {
  try {
    return await prisma.followUp.update({
      where: { id, workspaceId },
      data: { completedAt: new Date() },
    });
  } catch (error) {
    throw toDbError(error, { operation: "completeFollowUp" });
  }
}

export async function addApplicationDocument(input: {
  workspaceId: string;
  applicationId: string;
  kind: string;
  title: string;
  format: string;
  content: string;
  filename?: string | null;
  sha256?: string | null;
}) {
  try {
    return await prisma.applicationDocument.create({
      data: {
        workspaceId: input.workspaceId,
        applicationId: input.applicationId,
        kind: input.kind,
        title: input.title,
        format: input.format,
        content: input.content,
        filename: input.filename ?? null,
        sha256: input.sha256 ?? null,
      },
    });
  } catch (error) {
    throw toDbError(error, { operation: "addApplicationDocument" });
  }
}

async function recordEvent(input: {
  workspaceId: string;
  applicationId: string;
  fromStatus?: ApplicationStatus | null;
  toStatus: ApplicationStatus;
  note?: string | null;
  actorUserId?: string | null;
}) {
  await prisma.applicationEvent.create({
    data: {
      workspaceId: input.workspaceId,
      applicationId: input.applicationId,
      fromStatus: input.fromStatus ?? undefined,
      toStatus: input.toStatus,
      note: input.note ?? null,
      actorUserId: input.actorUserId ?? null,
    },
  });
}
