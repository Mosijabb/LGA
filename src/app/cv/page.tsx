import { headers } from "next/headers";
import { prisma } from "@/lib/db/prisma";
import { getWorkspaceContext } from "@/lib/workspace/context";
import { AppLayout } from "@/components/layout";
import { getAppEnv } from "@/lib/env/app";
import { listCvImports } from "@/lib/db/repositories/cv-import";
import { serializeCvImport } from "@/features/cv-management/import/serialize";
import { CvClient } from "./cv-client";

export const metadata = { title: "CV & Profile" };
export const dynamic = "force-dynamic";

async function getCvData() {
  // `headers()` is async in Next 16 and returns a Headers object, not a Request.
  // (Previously the function itself was cast to a Request, which threw on every load.)
  const ctx = await getWorkspaceContext(new Request("http://localhost", { headers: await headers() }));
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