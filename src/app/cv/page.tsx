import { headers } from "next/headers";
import { prisma } from "@/lib/db/prisma";
import { getWorkspaceContext } from "@/lib/workspace/context";
import { AppLayout } from "@/components/layout";
import { CvClient } from "./cv-client";

export const metadata = { title: "CV & Profile" };
export const dynamic = "force-dynamic";

async function getCvData() {
  const ctx = await getWorkspaceContext(headers as unknown as Request);
  const workspaceId = ctx.workspaceId;

  const [uploads, masterCv] = await Promise.all([
    prisma.upload.findMany({
      where: { workspaceId },
      orderBy: { createdAt: "desc" },
    }),
    prisma.masterCv.findUnique({
      where: { workspaceId },
    }),
  ]);

  return { uploads, masterCv };
}

export default async function CvRoute() {
  const data = await getCvData();
  return (
    <AppLayout>
      <CvClient initialUploads={data.uploads} initialMasterCv={data.masterCv} />
    </AppLayout>
  );
}