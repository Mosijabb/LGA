import { headers } from "next/headers";
import { getWorkspaceContext } from "@/lib/workspace/context";
import { getOrCreateWorkspaceSettings } from "@/lib/db/repositories/workspace-settings";
import { listIntegrationConnections } from "@/lib/db/repositories/providers";
import { AppLayout } from "@/components/layout";
import { SOURCE_PROVIDERS } from "@/features/job-discovery/source-registry";
import { SettingsClient } from "./settings-client";

export const metadata = { title: "Settings" };
export const dynamic = "force-dynamic";

async function getSettingsData() {
  const ctx = await getWorkspaceContext(new Request("http://localhost", { headers: await headers() }));
  const workspaceId = ctx.workspaceId;

  const [settings, connections] = await Promise.all([
    getOrCreateWorkspaceSettings(workspaceId),
    listIntegrationConnections(workspaceId),
  ]);

  return {
    settings: settings.ok
      ? {
          minFitScore: settings.data.minFitScore,
          keywords: settings.data.keywords,
          locations: settings.data.locations,
          remotePreference: settings.data.remotePreference as "REMOTE" | "HYBRID" | "ON_SITE" | "ANY",
          employmentTypes: settings.data.employmentTypes,
        }
      : null,
    connections: connections.map((c) => ({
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
  };
}

export default async function SettingsRoute() {
  const data = await getSettingsData();
  return (
    <AppLayout>
      <SettingsClient
        initialSettings={data.settings}
        initialConnections={data.connections}
        providers={SOURCE_PROVIDERS.map((p) => ({
          providerType: p.providerType,
          label: p.label,
          description: p.description,
          implemented: p.implemented,
          requiresCredential: p.requiresCredential,
          configField: p.configField ?? null,
        }))}
      />
    </AppLayout>
  );
}
