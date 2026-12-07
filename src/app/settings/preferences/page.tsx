import { getPageWorkspaceContext } from "@/lib/workspace/page-context";
import { getOrCreateWorkspaceSettings } from "@/lib/db/repositories/workspace-settings";
import { AppLayout } from "@/components/layout";
import { PreferencesClient } from "./preferences-client";

export const dynamic = "force-dynamic";

export default async function PreferencesSettingsRoute() {
  const ctx = await getPageWorkspaceContext("/settings/preferences");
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
          excludedCompanies: settings.data.excludedCompanies,
          excludedKeywords: settings.data.excludedKeywords,
          salaryMin: settings.data.salaryMin != null ? Number(settings.data.salaryMin) : null,
          salaryMax: settings.data.salaryMax != null ? Number(settings.data.salaryMax) : null,
          currency: settings.data.currency,
        } : null}
      />
    </AppLayout>
  );
}