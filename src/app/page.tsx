import { headers } from "next/headers";
import { getWorkspaceContext } from "@/lib/workspace/context";
import { loadOverviewData } from "@/app/dashboard/overview-data";
import { loadAttentionData } from "./home/attention-data";
import { loadActivityData } from "./home/activity-data";
import { loadAutomationStatusData } from "./home/automation-status-data";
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

  // Load attention items directly (no fetch)
  const attentionItems = await loadAttentionData(ctx.workspaceId, now);

  // Load recent activity directly (no fetch)
  const activities = await loadActivityData(ctx.workspaceId);

  // Load automation status directly (no fetch)
  const automationData = await loadAutomationStatusData(ctx.workspaceId);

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
        <AttentionSection items={attentionItems} />

        {/* Metrics Strip */}
        <MetricsStrip
          newMatches={overview.jobCount - overview.assessedCount}
          cvsTailored={overview.assessedCount}
          awaitingApproval={attentionItems.filter((i) => i.type === "review-document").length}
          applied={overview.countByStatus.get("APPLIED") ?? 0}
          interviews={overview.countByStatus.get("INTERVIEWING") ?? 0}
          responses={overview.countByStatus.get("RESPONDED") ?? 0}
        />

        {/* Recent AI Activity */}
        <RecentActivitySection activities={activities} />

        {/* Pipeline Overview */}
        <PipelineOverviewSection
          countByStatus={overview.countByStatus}
          activeApplications={overview.activeApplications}
        />
      </div>
    </AppLayout>
  );
}
