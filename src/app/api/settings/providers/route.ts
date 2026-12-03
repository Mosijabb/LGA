import { z } from "zod";

import { ok, route } from "@/lib/api/handlers";
import {
  listProviderAccounts,
  listIntegrationConnections,
  upsertProviderAccount,
  deleteProviderAccount,
  listWorkspaceTaskModels,
} from "@/lib/db/repositories/providers";
import { sealSecret } from "@/lib/security/crypto";

export const dynamic = "force-dynamic";

/** Seal secrets with the app key before persisting. */
const seal = (plaintext: string) => sealSecret(plaintext);

// --- Provider accounts & connections ----------------------------------------

export const GET = route(async ({ workspace }) => {
  const [accounts, connections, taskModels] = await Promise.all([
    listProviderAccounts(workspace.workspaceId),
    listIntegrationConnections(workspace.workspaceId),
    listWorkspaceTaskModels(workspace.workspaceId),
  ]);
  return ok({ accounts, connections, taskModels });
});

const providerSchema = z.object({
  provider: z.enum(["openrouter", "upstage", "openai_compatible"]).optional(),
  name: z.string().min(1).max(120).optional(),
  baseUrl: z.string().url().optional().nullable(),
  secret: z.string().min(1).optional(),
  enabled: z.boolean().optional(),
  defaultModel: z.string().optional().nullable(),
  temperature: z.number().min(0).max(2).optional(),
  maxOutputTokens: z.number().int().positive().optional(),
  timeoutMs: z.number().int().positive().optional(),
  retryAttempts: z.number().int().min(0).max(10).optional(),
});

export const POST = route(async ({ request, workspace }) => {
  const body = await request.json().catch(() => null);
  const parsed = providerSchema.safeParse(body);
  if (!parsed.success) return Response.json({ success: false, error: { message: "Invalid provider configuration" } }, { status: 400 });
  const data = parsed.data;
  if (!data.provider || !data.name) {
    return Response.json({ success: false, error: { message: "Provider and name are required" } }, { status: 400 });
  }
  const account = await upsertProviderAccount({
    workspaceId: workspace.workspaceId,
    provider: data.provider,
    name: data.name,
    baseUrl: data.baseUrl ?? null,
    secret: data.secret ?? null,
    enabled: data.enabled,
    defaultModel: data.defaultModel ?? null,
    temperature: data.temperature ?? null,
    maxOutputTokens: data.maxOutputTokens ?? null,
    timeoutMs: data.timeoutMs ?? null,
    retryAttempts: data.retryAttempts ?? null,
    seal,
  });
  return Response.json(ok({ account: { ...account, secretCiphertext: undefined, secretHint: undefined } }), { status: 201 });
});

const idSchema = z.object({ id: z.string().min(1) });

export async function DELETE(request: Request) {
  const body = await request.json().catch(() => null);
  const parsed = idSchema.safeParse(body);
  if (!parsed.success) return Response.json({ success: false, error: { message: "Missing id" } }, { status: 400 });
  const { authed } = await import("@/lib/api/handlers");
  const authedResult = await authed(request as never);
  if ("error" in authedResult) return authedResult.error;
  await deleteProviderAccount(authedResult.context.workspace.workspaceId, parsed.data.id);
  return Response.json(ok({ deleted: true }));
}