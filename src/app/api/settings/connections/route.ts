import { z } from "zod";

import { ok, route } from "@/lib/api/handlers";
import {
  upsertIntegrationConnection,
  deleteIntegrationConnection,
  markConnectionSync,
  setWorkspaceTaskModel,
} from "@/lib/db/repositories/providers";
import { sealSecret } from "@/lib/security/crypto";
import { getConnector } from "@/lib/search/connectors";

export const dynamic = "force-dynamic";

const seal = (plaintext: string) => sealSecret(plaintext);

const connectionSchema = z.object({
  providerType: z.string().min(1),
  name: z.string().min(1).max(120),
  endpoint: z.string().url().optional().nullable(),
  config: z.record(z.string(), z.unknown()).optional(),
  secret: z.string().min(1).optional(),
  enabled: z.boolean().optional(),
  requestLimit: z.number().int().min(1).max(200).optional(),
});

export const POST = route(async ({ request, workspace }) => {
  const body = await request.json().catch(() => null);
  const parsed = connectionSchema.safeParse(body);
  if (!parsed.success) return Response.json({ success: false, error: { message: "Invalid connection configuration" } }, { status: 400 });
  const data = parsed.data;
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
  return Response.json(ok({ connection: { ...connection, secretCiphertext: undefined, secretHint: undefined } }), { status: 201 });
});

export async function DELETE(request: Request) {
  const body = await request.json().catch(() => null);
  const parsed = idSchema.safeParse(body);
  if (!parsed.success) return Response.json({ success: false, error: { message: "Missing id" } }, { status: 400 });
  const { authed } = await import("@/lib/api/handlers");
  const authedResult = await authed(request as never);
  if ("error" in authedResult) return authedResult.error;
  await deleteIntegrationConnection(authedResult.context.workspace.workspaceId, parsed.data.id);
  return Response.json(ok({ deleted: true }));
}

const idSchema = z.object({ id: z.string().min(1) });

// --- Connection test (no job fetching) ---------------------------------------

export const POST_TEST = route(async ({ request }) => {
  const body = await request.json().catch(() => null);
  const parsed = z
    .object({
      providerType: z.string().min(1),
      endpoint: z.string().url().optional().nullable(),
      config: z.record(z.string(), z.unknown()).optional(),
      secret: z.string().optional(),
    })
    .safeParse(body);
  if (!parsed.success) return Response.json({ success: false, error: { message: "Invalid configuration" } }, { status: 400 });

  const connector = getConnector(parsed.data.providerType);
  if (!connector) {
    return Response.json({ ok: false, message: `Unknown provider type "${parsed.data.providerType}".` }, { status: 400 });
  }
  const result = await connector.test({
    providerType: parsed.data.providerType,
    endpoint: parsed.data.endpoint ?? undefined,
    config: (parsed.data.config ?? {}) as Record<string, unknown>,
    secret: parsed.data.secret ?? null,
  });
  return Response.json(result, { status: result.ok ? 200 : 502 });
});

// --- Task model configuration ------------------------------------------------

const taskSchema = z.object({
  task: z.string().min(1),
  providerAccountId: z.string().min(1).optional().nullable(),
  modelId: z.string().min(1),
  fallbacks: z.array(z.string()).optional(),
});

export const POST_TASK = route(async ({ request, workspace }) => {
  const body = await request.json().catch(() => null);
  const parsed = taskSchema.safeParse(body);
  if (!parsed.success) return Response.json({ success: false, error: { message: "Invalid task model" } }, { status: 400 });
  const config = await setWorkspaceTaskModel({
    workspaceId: workspace.workspaceId,
    task: parsed.data.task,
    providerAccountId: parsed.data.providerAccountId ?? null,
    modelId: parsed.data.modelId,
    fallbacks: parsed.data.fallbacks,
  });
  return Response.json(ok({ config }));
});

// --- Sync status update (called by the runner after a source sync) ------------

export const POST_SYNC = route(async ({ request }) => {
  const body = await request.json().catch(() => null);
  const parsed = z.object({ id: z.string().min(1), status: z.string(), error: z.string().optional() }).safeParse(body);
  if (!parsed.success) return Response.json({ success: false, error: { message: "Invalid payload" } }, { status: 400 });
  await markConnectionSync(parsed.data.id, parsed.data.status, parsed.data.error ?? null);
  return Response.json(ok({ ok: true }));
});