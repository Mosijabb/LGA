import { getPageWorkspaceContext } from "@/lib/workspace/page-context";
import { ActivityClient } from "./activity-client";

export const dynamic = "force-dynamic";

export default async function ActivityRoute() {
  const ctx = await getPageWorkspaceContext("/activity");

  return (
    <ActivityClient workspaceId={ctx.workspaceId} />
  );
}