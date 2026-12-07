import { getPageWorkspaceContext } from "@/lib/workspace/page-context";
import { AppLayout } from "@/components/layout";
import { ActivityClient } from "./activity-client";

export const dynamic = "force-dynamic";

export default async function ActivityRoute() {
  const ctx = await getPageWorkspaceContext("/activity");

  return (
    <AppLayout currentLabel="Activity">
      <ActivityClient workspaceId={ctx.workspaceId} />
    </AppLayout>
  );
}