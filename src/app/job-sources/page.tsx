import { headers } from "next/headers";
import { getWorkspaceContext } from "@/lib/workspace/context";
import { listIntegrationConnections } from "@/lib/db/repositories/providers";
import { AppLayout } from "@/components/layout";
import { Header } from "@/components/layout/header";
import { SOURCE_PROVIDERS } from "@/features/job-discovery/source-registry";
import { SettingsSourcesSection } from "@/app/settings/settings-sources-section";
import type { ConnectionView, ProviderView } from "@/app/settings/settings-types";

export const metadata = { title: "Job Sources" };
export const dynamic = "force-dynamic";

async function getSourcesData(): Promise<{ connections: ConnectionView[]; providers: ProviderView[] }> {
  const ctx = await getWorkspaceContext(new Request("http://localhost", { headers: await headers() }));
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
    })),
  };
}

export default async function JobSourcesRoute() {
  const { connections, providers } = await getSourcesData();
  return (
    <AppLayout>
      <div className="space-y-6">
        <Header
          title="Job Sources"
          description="Connect the places LGA searches. A source counts as working only after a live test succeeds."
        />
        <SettingsSourcesSection initialConnections={connections} providers={providers} />
      </div>
    </AppLayout>
  );
}
