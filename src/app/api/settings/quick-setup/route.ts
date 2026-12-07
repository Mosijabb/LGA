import { z } from "zod";

import { route, ok, fail } from "@/lib/api/handlers";
import { appErrors } from "@/lib/errors/app-error";
import {
  upsertIntegrationConnection,
  markConnectionSync,
  getIntegrationConnectionSecret,
  listIntegrationConnections,
} from "@/lib/db/repositories/providers";
import { decryptSecret } from "@/lib/security/crypto";
import { getConnector } from "@/lib/search/connectors";
import { DEFAULT_ENABLED_PROVIDERS } from "@/features/job-discovery/source-registry";
import { getCuratedByProvider } from "@/features/job-discovery/curated-companies";

export const dynamic = "force-dynamic";

const quickSetupSchema = z.object({
  /** Provider types to enable (default: all keyless defaults) */
  providers: z.array(z.string().min(1).max(40)).max(50).optional(),
  /** Curated companies to add for ATS providers */
  curatedCompanies: z
    .array(
      z.object({
        providerType: z.enum(["greenhouse", "lever", "ashby"]),
        companyNames: z.array(z.string().max(120)).max(200),
      })
    )
    .optional(),
  /** Whether to test connections after creating */
  testConnections: z.boolean().default(false),
});

/**
 * POST /api/settings/quick-setup
 * Auto-configure job sources for a workspace.
 * - Enables default keyless providers (Himalayas, Remotive, RemoteOK, Jobicy, Arbeitnow, Arbetsförmedlingen)
 * - Optionally adds curated ATS company sources (Greenhouse, Lever, Ashby)
 * - Optionally tests all connections
 */
export const POST = route(async ({ request, workspace }) => {
  const body = await request.json().catch(() => null);
  const parsed = quickSetupSchema.safeParse(body ?? {});
  if (!parsed.success) return fail(appErrors.validation("Invalid request body."), 400);

  const { providers = DEFAULT_ENABLED_PROVIDERS, curatedCompanies = [], testConnections = false } = parsed.data;

  const results: Array<{ providerType: string; name: string; success: boolean; error?: string }> = [];

  // 1. Enable default keyless providers (no config needed)
  for (const providerType of providers) {
    try {
      await upsertIntegrationConnection({
        workspaceId: workspace.workspaceId,
        providerType,
        name: providerType,
        config: {},
        enabled: true,
        requestLimit: 50,
      });
      results.push({ providerType, name: providerType, success: true });
    } catch (error) {
      results.push({
        providerType,
        name: providerType,
        success: false,
        error: error instanceof Error ? error.message : "Unknown error",
      });
    }
  }

  // 2. Add curated ATS companies
  for (const { providerType, companyNames } of curatedCompanies) {
    const curated = getCuratedByProvider(providerType);
    const toAdd = curated.filter((c) => companyNames.includes(c.name));

    for (const company of toAdd) {
      try {
        const configKey = providerType === "greenhouse" || providerType === "ashby" ? "board" : "company";
        await upsertIntegrationConnection({
          workspaceId: workspace.workspaceId,
          providerType,
          name: company.name,
          config: { [configKey]: company.boardToken },
          enabled: true,
          requestLimit: 50,
        });
        results.push({ providerType, name: company.name, success: true });
      } catch (error) {
        results.push({
          providerType,
          name: company.name,
          success: false,
          error: error instanceof Error ? error.message : "Unknown error",
        });
      }
    }
  }

  // 3. Optionally test all connections and surface the outcome per source.
  const tested: Array<{ providerType: string; name: string; ok: boolean; message?: string }> = [];
  if (testConnections) {
    const saved = await listIntegrationConnections(workspace.workspaceId);
    for (const c of saved) {
      const connector = getConnector(c.providerType);
      if (!connector) continue;
      try {
        const sealed = await getIntegrationConnectionSecret(workspace.workspaceId, c.id);
        const secret = sealed?.secretCiphertext ? decryptSecret(sealed.secretCiphertext) : null;
        const result = await connector.test({
          providerType: c.providerType,
          endpoint: c.endpoint ?? undefined,
          config: (c.config ?? {}) as Record<string, unknown>,
          secret,
        });
        await markConnectionSync(workspace.workspaceId, c.id, result.ok ? "OK" : "ERROR", result.ok ? null : result.message);
        tested.push({ providerType: c.providerType, name: c.name, ok: result.ok, message: result.message });
      } catch (error) {
        await markConnectionSync(workspace.workspaceId, c.id, "ERROR", error instanceof Error ? error.message : "Unknown error");
        tested.push({
          providerType: c.providerType,
          name: c.name,
          ok: false,
          message: error instanceof Error ? error.message : "Unknown error",
        });
      }
    }
  }

  return ok({ results, tested });
});