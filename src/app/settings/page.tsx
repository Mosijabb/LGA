import { headers } from "next/headers";
import { prisma } from "@/lib/db/prisma";
import { getWorkspaceContext } from "@/lib/workspace/context";
import { AppLayout } from "@/components/layout";
import { SettingsClient } from "./settings-client";

export const metadata = { title: "Settings" };
export const dynamic = "force-dynamic";

async function getSettingsData() {
  const ctx = await getWorkspaceContext(headers as unknown as Request);
  const workspaceId = ctx.workspaceId;

  const [providers, connections] = await Promise.all([
    prisma.providerAccount.findMany({
      where: { workspaceId },
    }),
    prisma.integrationConnection.findMany({
      where: { workspaceId },
    }),
  ]);

  return { providers, connections };
}

export default async function SettingsRoute() {
  const data = await getSettingsData();
  return (
    <AppLayout>
      <SettingsClient initialProviders={data.providers} initialConnections={data.connections} />
    </AppLayout>
  );
}
