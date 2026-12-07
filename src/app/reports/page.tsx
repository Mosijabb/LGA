import { getPageWorkspaceContext } from "@/lib/workspace/page-context";
import { AppLayout } from "@/components/layout";
import { buildActivityReport } from "@/features/reports/activity-report";
import { prisma } from "@/lib/db/prisma";
import { ReportsClient } from "./reports-client";

export const metadata = { title: "Reports" };
export const dynamic = "force-dynamic";

async function getReportsData() {
  const ctx = await getPageWorkspaceContext("/reports");
  const now = new Date();
  const from = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);
  const report = await buildActivityReport({
    workspaceId: ctx.workspaceId,
    from,
    to: now,
    prisma,
  });
  return {
    initialReport: report,
    defaultFrom: from.toISOString().slice(0, 10),
    defaultTo: now.toISOString().slice(0, 10),
  };
}

export default async function ReportsRoute() {
  const data = await getReportsData();
  return (
    <AppLayout>
      <ReportsClient
        initialReport={data.initialReport}
        defaultFrom={data.defaultFrom}
        defaultTo={data.defaultTo}
      />
    </AppLayout>
  );
}
