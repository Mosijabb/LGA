// ---------------------------------------------------------------------------
// Connection -> JobSource resolution
// ---------------------------------------------------------------------------
// Discovery stores listings against a `JobSource` row (a foreign key), while the
// user configures an `IntegrationConnection` (holding credentials). This module
// bridges the two idempotently: the same connection always resolves to the same
// `JobSource`, identified by the unique (workspaceId, kind, name) key.
import "server-only";

import { prisma } from "@/lib/db/prisma";
import { kindForProvider } from "./source-registry";

/**
 * Return the `JobSource` id for a connection, creating it when missing.
 * The JobSource name mirrors the connection so the two stay recognizable.
 */
export async function ensureJobSourceForConnection(input: {
  workspaceId: string;
  providerType: string;
  connectionName: string;
  config: Record<string, unknown>;
  enabled: boolean;
}): Promise<string> {
  const kind = kindForProvider(input.providerType);
  const name = `${input.providerType}:${input.connectionName}`;
  const config = { providerType: input.providerType, ...input.config } as object;
  const source = await prisma.jobSource.upsert({
    where: { workspaceId_kind_name: { workspaceId: input.workspaceId, kind, name } },
    create: { workspaceId: input.workspaceId, kind, name, config, enabled: input.enabled },
    update: { config, enabled: input.enabled },
    select: { id: true },
  });
  return source.id;
}

