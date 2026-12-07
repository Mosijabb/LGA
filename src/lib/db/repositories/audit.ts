// ---------------------------------------------------------------------------
// Audit repository
// ---------------------------------------------------------------------------
// Append-only audit events. Writes are the primary operation; there is no
// update/delete exposed here so history is not silently altered. `workspaceId`
// and `actorUserId` are nullable to allow system-level events, but domain events
// should always carry the workspace.
import "server-only";

import { prisma } from "@/lib/db/prisma";
import { toDbError } from "@/lib/db/errors";
import type { AuditEventType } from "@prisma/client";

export async function recordAudit(input: {
  action: AuditEventType;
  workspaceId?: string | null;
  actorUserId?: string | null;
  target?: string | null;
  metadata?: Record<string, unknown>;
}) {
  try {
    return await prisma.auditEvent.create({
      data: {
        action: input.action,
        workspaceId: input.workspaceId ?? null,
        actorUserId: input.actorUserId ?? null,
        target: input.target ?? null,
        metadata: (input.metadata ?? {}) as object,
      },
    });
  } catch (error) {
    throw toDbError(error, { operation: "recordAudit" });
  }
}

export async function listAuditByWorkspace(workspaceId: string, limit = 100) {
  try {
    return await prisma.auditEvent.findMany({
      where: { workspaceId },
      orderBy: { createdAt: "desc" },
      take: limit,
    });
  } catch (error) {
    throw toDbError(error, { operation: "listAuditByWorkspace" });
  }
}