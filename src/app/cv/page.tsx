import { prisma } from "@/lib/db/prisma";
import { getPageWorkspaceContext } from "@/lib/workspace/page-context";
import { AppLayout } from "@/components/layout";
import { getAppEnv } from "@/lib/env/app";
import { listCvImports } from "@/lib/db/repositories/cv-import";
import { serializeCvImport } from "@/features/cv-management/import/serialize";
import { CvClient } from "./cv-client";

export const metadata = { title: "CV & Profile" };
export const dynamic = "force-dynamic";

async function getCvData() {
  const ctx = await getPageWorkspaceContext("/cv");
  const workspaceId = ctx.workspaceId;

  const [uploads, masterCv, imports] = await Promise.all([
    prisma.upload.findMany({
      // CV_IMPORT documents are shown by the import panel, not the legacy table.
      where: { workspaceId, ownerType: { not: "CV_IMPORT" } },
      orderBy: { createdAt: "desc" },
    }),
    prisma.masterCv.findUnique({
      where: { workspaceId },
    }),
    listCvImports(workspaceId),
  ]);

  return {
    uploads,
    masterCv,
    imports: imports.ok ? imports.data.map(serializeCvImport) : [],
  };
}

export default async function CvRoute() {
  const data = await getCvData();
  return (
    <AppLayout>
      <CvClient
        initialUploads={data.uploads}
        initialMasterCv={data.masterCv}
        initialImports={data.imports}
        maxUploadBytes={getAppEnv().LGA_CV_MAX_UPLOAD_BYTES}
      />
    </AppLayout>
  );
}