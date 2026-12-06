import { headers } from "next/headers";
import { getWorkspaceContext } from "@/lib/workspace/context";
import { loadOverviewData } from "@/app/dashboard/overview-data";
import { AppLayout } from "@/components/layout";
import { AutomationStatusSection } from "./home/AutomationStatusSection";
import { AttentionSection } from "./home/AttentionSection";
import { MetricsStrip } from "./home/MetricsStrip";
import { RecentActivitySection } from "./home/RecentActivitySection";
import { PipelineOverviewSection } from "./home/PipelineOverviewSection";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  const now = new Date();
  const ctx = await getWorkspaceContext(new Request("http://localhost", { headers: await headers() }));

  // Load overview data for metrics and pipeline
  const overview = await loadOverviewData(ctx.workspaceId, now);

  // Fetch attention items
  const attentionRes = await fetch(new URL("/api/attention", "http://localhost"), {
    headers: { Cookie: (await headers()).get("cookie") ?? "" },
  });
  const attentionData = attentionRes.ok ? await attentionRes.json() : { items: [] };

  // Fetch recent activity
  const activityRes = await fetch(new URL("/api/activity", "http://localhost"), {
    headers: { Cookie: (await headers()).get("cookie") ?? "" },
  });
  const activityData = activityRes.ok ? await activityRes.json() : { activities: [] };

  // Fetch automation status
  const automationRes = await fetch(new URL("/api/automation/status", "http://localhost"), {
    headers: { Cookie: (await headers()).get("cookie") ?? "" },
  });
  const automationData = automationRes.ok ? await automationRes.json() : {
    status: "paused",
    automationEnabled: false,
    currentStep: null,
    lastRun: null,
  };

  const greeting = now.getHours() < 12 ? "Good morning" : now.getHours() < 18 ? "Good afternoon" : "Good evening";

  return (
    <AppLayout currentLabel="Home">
      <div className="space-y-6 max-w-[1100px]">
        {/* Page Title */}
        <div className="flex items-center justify-between gap-4">
          <div className="space-y-1">
            <h1 className="text-page-title text-foreground">{greeting}</h1>
            <p className="text-body text-muted-foreground">Control Center — {overview.jobCount} jobs, {overview.activeApplications} active applications</p>
          </div>
        </div>

        {/* Automation Status */}
        <AutomationStatusSection
          status={automationData.status}
          automationEnabled={automationData.automationEnabled}
          currentStep={automationData.currentStep}
          lastRun={automationData.lastRun}
        />

        {/* Needs Your Attention */}
        <AttentionSection items={attentionData.items ?? []} />

        {/* Metrics Strip */}
        <MetricsStrip
          newMatches={overview.jobCount - overview.assessedCount}
          cvsTailored={overview.assessedCount}
          awaitingApproval={attentionData.items?.filter((i: any) => i.type === "review-document").length ?? 0}
          applied={overview.countByStatus.get("APPLIED") ?? 0}
          interviews={overview.countByStatus.get("INTERVIEWING") ?? 0}
          responses={overview.countByStatus.get("RESPONDED") ?? 0}
        />

        {/* Recent AI Activity */}
        <RecentActivitySection activities={activityData.activities ?? []} />

        {/* Pipeline Overview */}
        <PipelineOverviewSection
          countByStatus={overview.countByStatus}
          activeApplications={overview.activeApplications}
        />
      </div>
    </AppLayout>
  );
}
