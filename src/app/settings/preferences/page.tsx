import { headers } from "next/headers";
import { getWorkspaceContext } from "@/lib/workspace/context";
import { getOrCreateWorkspaceSettings } from "@/lib/db/repositories/workspace-settings";
import { AppLayout } from "@/components/layout";
import { PreferencesClient } from "./preferences-client";

export const dynamic = "force-dynamic";

export default async function PreferencesSettingsRoute() {
  const ctx = await getWorkspaceContext(new Request("http://localhost", { headers: await headers() }));
  const settings = await getOrCreateWorkspaceSettings(ctx.workspaceId);

  return (
    <AppLayout currentLabel="Job Preferences">
      <PreferencesClient
        initialSettings={settings.ok ? {
          minFitScore: settings.data.minFitScore,
          keywords: settings.data.keywords,
          locations: settings.data.locations,
          remotePreference: settings.data.remotePreference as "REMOTE" | "HYBRID" | "ON_SITE" | "ANY",
          employmentTypes: settings.data.employmentTypes,
        } : null}
      />
    </AppLayout>
  );
}