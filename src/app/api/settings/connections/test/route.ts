// ---------------------------------------------------------------------------
// POST /api/settings/connections/test
// ---------------------------------------------------------------------------
// Live connectivity check for a job source. Body: { id } tests a saved
// connection (its stored credential is decrypted server-side); or
// { providerType, config, endpoint?, secret? } tests an unsaved draft.
// The result is persisted on saved connections as lastSyncStatus/lastError.
// Secrets are never returned or logged.
import { z } from "zod";

import { prisma } from "@/lib/db/prisma";
import { ok, fail, route } from "@/lib/api/handlers";
import { appErrors } from "@/lib/errors/app-error";
import { getConnector } from "@/lib/search/connectors";
import { decryptSecret } from "@/lib/security/crypto";
import { markConnectionSync } from "@/lib/db/repositories/providers";
import { checkSourceEndpoint } from "@/lib/search/endpoint";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const bodySchema = z.object({
  id: z.string().min(1).max(64).optional(),
  providerType: z.string().min(1).max(40).optional(),
  endpoint: z.string().url().max(500).optional().nullable(),
  config: z.record(z.string(), z.unknown()).optional(),
  secret: z.string().min(1).max(500).optional(),
});

export const POST = route(async ({ request, workspace }) => {
  const body = await request.json().catch(() => null);
  const parsed = bodySchema.safeParse(body);
  if (!parsed.success) return fail(appErrors.validation("Invalid test request."), 400);

  let providerType = parsed.data.providerType;
  let endpoint = parsed.data.endpoint ?? null;
  let config = (parsed.data.config ?? {}) as Record<string, unknown>;
  let secret: string | null = parsed.data.secret ?? null;
  let savedId: string | null = null;

  if (parsed.data.id) {
    const saved = await prisma.integrationConnection.findFirst({
      where: { id: parsed.data.id, workspaceId: workspace.workspaceId },
    });
    if (!saved) return fail(appErrors.notFound("Job source not found."), 404);
    savedId = saved.id;
    providerType = saved.providerType;
    endpoint = saved.endpoint;
    config = (saved.config ?? {}) as Record<string, unknown>;
    secret = saved.secretCiphertext ? decryptSecret(saved.secretCiphertext) : null;
  }

  if (!providerType) return fail(appErrors.validation("A provider type is required."), 400);
  const connector = getConnector(providerType);
  if (!connector) return fail(appErrors.validation(`Unknown job source type "${providerType}".`), 400);

  // SSRF: a draft (or a connection saved before this check existed) must not
  // point at a private address. The connector's safeFetch re-checks per hop.
  const endpointError = await checkSourceEndpoint(providerType, endpoint);
  if (endpointError) {
    if (savedId) await markConnectionSync(workspace.workspaceId, savedId, "ERROR", endpointError.message);
    return ok({ ok: false, message: endpointError.message });
  }

  const result = await connector.test({ providerType, endpoint: endpoint ?? undefined, config, secret });

  if (savedId) {
    await markConnectionSync(workspace.workspaceId, savedId, result.ok ? "OK" : "ERROR", result.ok ? null : result.message);
  }

  return ok({ ok: result.ok, message: result.message });
});
