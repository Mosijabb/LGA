import { getPageWorkspaceContext } from "@/lib/workspace/page-context";
import { listIntegrationConnections } from "@/lib/db/repositories/providers";
import { SOURCE_PROVIDERS } from "@/features/job-discovery/source-registry";

import { SettingsSourcesSection } from "../settings-sources-section";
import type { ConnectionView, ProviderView } from "../settings-types";

export const metadata = { title: "Job sources" };
export const dynamic = "force-dynamic";

async function getSourcesData(): Promise<{ connections: ConnectionView[]; providers: ProviderView[] }> {
  const ctx = await getPageWorkspaceContext("/settings/sources");
  const rows = await listIntegrationConnections(ctx.workspaceId);

  return {
    connections: rows.map((c) => ({
      id: c.id,
      providerType: c.providerType,
      name: c.name,
      endpoint: c.endpoint,
      config: (c.config ?? {}) as Record<string, unknown>,
      enabled: c.enabled,
      requestLimit: c.requestLimit,
      hasSecret: c.hasSecret,
      maskedHint: c.maskedHint,
      lastSyncStatus: c.lastSyncStatus,
      lastError: c.lastError,
      lastSyncAt: c.lastSyncAt ? c.lastSyncAt.toISOString() : null,
    })),
    providers: SOURCE_PROVIDERS.map((p) => ({
      providerType: p.providerType,
      label: p.label,
      description: p.description,
      implemented: p.implemented,
      requiresCredential: p.requiresCredential,
      configField: p.configField ?? null,
      credentialLabel: p.credentialLabel ?? null,
    })),
  };
}

export default async function JobSourcesSettingsRoute() {
  const { connections, providers } = await getSourcesData();
  return <SettingsSourcesSection initialConnections={connections} providers={providers} />;
}
