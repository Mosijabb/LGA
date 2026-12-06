import { headers } from "next/headers";
import { getWorkspaceContext } from "@/lib/workspace/context";
import { AppLayout } from "@/components/layout";
import { ActivityClient } from "./activity-client";

export const dynamic = "force-dynamic";

export default async function ActivityRoute() {
  const ctx = await getWorkspaceContext(new Request("http://localhost", { headers: await headers() }));

  return (
    <AppLayout currentLabel="Activity">
      <ActivityClient workspaceId={ctx.workspaceId} />
    </AppLayout>
  );
}