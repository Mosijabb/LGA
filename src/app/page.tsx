import Link from "next/link";
import { headers } from "next/headers";
import { Compass } from "lucide-react";

import { getWorkspaceContext } from "@/lib/workspace/context";
import { DEADLINE_WINDOW_DAYS, loadOverviewData } from "@/app/dashboard/overview-data";
import { AppLayout } from "@/components/layout";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";

import { loadAttentionData } from "./home/attention-data";
import { loadActivityData } from "./home/activity-data";
import { loadAutomationStatusData } from "./home/automation-status-data";
import { AutomationStatusSection } from "./home/AutomationStatusSection";
import { AttentionSection } from "./home/AttentionSection";
import { BestMatchesSection, DeadlinesSection } from "./home/BestMatchesSection";
import { MetricsStrip } from "./home/MetricsStrip";
import { RecentActivitySection } from "./home/RecentActivitySection";
import { PipelineOverviewSection } from "./home/PipelineOverviewSection";
import { WeeklyChartSection } from "./home/WeeklyChartSection";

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

  const unassessed = Math.max(0, overview.jobCount - overview.assessedCount);
  const awaitingReview = attentionItems.filter((i) => i.type === "review-document").length;
  const interviews = overview.countByStatus.get("INTERVIEW") ?? 0;
  const applied = overview.countByStatus.get("APPLIED") ?? 0;
  const nextDeadline = overview.deadlines[0];

  const subtitle = [
    `${overview.jobCount} jobs tracked`,
    `${overview.readyCount} ready to apply`,
    nextDeadline
      ? `next deadline ${nextDeadline.dueAt.toLocaleDateString("en-US", { month: "short", day: "numeric" })}`
      : null,
  ]
    .filter(Boolean)
    .join(", ");

  return (
    <AppLayout currentLabel="Home">
      {/* Page header (reference .ph) */}
      <div className="mb-5 flex flex-wrap items-end gap-4">
        <div className="min-w-0">
          <h1 className="text-page-title text-foreground">{greeting}</h1>
          <p className="mt-0.5 text-muted-foreground">{subtitle}.</p>
        </div>
        <span className="flex-1" />
        <AutomationStatusSection
          status={automationData.status}
          automationEnabled={automationData.automationEnabled}
          currentStep={automationData.currentStep}
          lastRun={automationData.lastRun}
        />
        <Button asChild>
          <Link href="/jobs">
            <Compass className="size-4" aria-hidden /> Review new matches
          </Link>
        </Button>
      </div>

      <MetricsStrip
        items={[
          { label: "Not yet assessed", value: unassessed, detail: `${overview.jobCount} jobs tracked`, href: "/jobs" },
          {
            label: "Ready to apply",
            value: overview.readyCount,
            detail: `${awaitingReview} documents to review`,
            href: "/applications?stage=READY_TO_APPLY",
          },
          {
            label: "Active applications",
            value: overview.activeApplications,
            detail: `${applied} applied, ${interviews} in interview`,
            href: "/applications",
          },
          {
            label: "Average fit",
            value: overview.averageFit ?? "–",
            detail: `Across ${overview.assessedCount} assessments`,
          },
        ]}
      />

      <div className="mb-3 grid gap-3 xl:grid-cols-[minmax(0,1.55fr)_minmax(0,1fr)]">
        <BestMatchesSection matches={overview.bestMatches} />
        <DeadlinesSection deadlines={overview.deadlines} now={now} windowDays={DEADLINE_WINDOW_DAYS} />
      </div>

      <div className="grid items-start gap-3 xl:grid-cols-[minmax(0,1.55fr)_minmax(0,1fr)]">
        <div className="grid min-w-0 gap-3">
          <WeeklyChartSection weekly={overview.weekly} labels={overview.weekLabels} />
          <AttentionSection items={attentionItems} />
        </div>
        <Card className="overflow-hidden">
          <PipelineOverviewSection
            countByStatus={overview.countByStatus}
            activeApplications={overview.activeApplications}
          />
          <div className="border-t border-line-soft">
            <RecentActivitySection activities={activities} />
          </div>
        </Card>
      </div>
    </AppLayout>
  );
}
