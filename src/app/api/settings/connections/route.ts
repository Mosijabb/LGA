// ---------------------------------------------------------------------------
// /api/settings/connections
// ---------------------------------------------------------------------------
//   GET    -> the workspace's job-source connections (secrets masked)
//   POST   -> create or update a connection (secret encrypted at rest)
//   DELETE -> remove a connection (body: { id })
// Workspace-scoped; the workspace comes only from the session.
import { z } from "zod";

import { ok, fail, route } from "@/lib/api/handlers";
import { appErrors } from "@/lib/errors/app-error";
import {
  listIntegrationConnections,
  upsertIntegrationConnection,
  deleteIntegrationConnection,
} from "@/lib/db/repositories/providers";
import { sealSecret } from "@/lib/security/crypto";
import { getSourceProvider } from "@/features/job-discovery/source-registry";
import { checkSourceEndpoint } from "@/lib/search/endpoint";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const seal = (plaintext: string) => sealSecret(plaintext);

const connectionSchema = z.object({
  providerType: z.string().min(1).max(40),
  name: z.string().trim().min(1).max(120),
  endpoint: z.string().url().max(500).optional().nullable(),
  config: z.record(z.string(), z.unknown()).optional(),
  /** Credential (e.g. Adzuna "appId:appKey"). Only stored when provided. */
  secret: z.string().min(1).max(500).optional(),
  enabled: z.boolean().optional(),
  requestLimit: z.number().int().min(1).max(200).optional(),
});

const deleteSchema = z.object({ id: z.string().min(1).max(64) });

export const GET = route(async ({ workspace }) => {
  const connections = await listIntegrationConnections(workspace.workspaceId);
  return ok({ connections });
});

export const POST = route(async ({ request, workspace }) => {
  const body = await request.json().catch(() => null);
  const parsed = connectionSchema.safeParse(body);
  if (!parsed.success) {
    return fail(appErrors.validation("Invalid connection configuration."), 400);
  }
  const data = parsed.data;

  const provider = getSourceProvider(data.providerType);
  if (!provider) {
    return fail(appErrors.validation(`Unknown job source type "${data.providerType}".`), 400);
  }
  // SSRF: refuse private/loopback/metadata targets before the URL is stored.
  const endpointError = await checkSourceEndpoint(data.providerType, data.endpoint);
  if (endpointError) return fail(endpointError, 400);

  if (provider.requiresCredential && !data.secret) {
    // Credentials are required for the first save; later saves may omit the secret to keep it.
    const existing = (await listIntegrationConnections(workspace.workspaceId)).find(
      (c) => c.providerType === data.providerType && c.name === data.name
    );
    if (!existing?.hasSecret) {
      return fail(appErrors.validation(`${provider.label} requires credentials.`), 400);
    }
  }

  const connection = await upsertIntegrationConnection({
    workspaceId: workspace.workspaceId,
    providerType: data.providerType,
    name: data.name,
    endpoint: data.endpoint ?? null,
    config: (data.config ?? {}) as Record<string, unknown>,
    secret: data.secret ?? null,
    enabled: data.enabled,
    requestLimit: data.requestLimit,
    seal,
  });
  return ok({ connection: sanitize(connection) }, { status: 201 });
});

export const DELETE = route(async ({ request, workspace }) => {
  const body = await request.json().catch(() => null);
  const parsed = deleteSchema.safeParse(body);
  if (!parsed.success) return fail(appErrors.validation("A connection id is required."), 400);
  await deleteIntegrationConnection(workspace.workspaceId, parsed.data.id);
  return ok({ deleted: true });
});

/** Never return ciphertext or the full hint to the client. */
function sanitize<T extends { secretCiphertext?: string | null; secretHint?: string | null }>(row: T) {
  const { secretCiphertext: _c, secretHint: _h, ...rest } = row;
  return rest;
}
