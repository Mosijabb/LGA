import Link from "next/link";
import { ArrowLeft } from "lucide-react";

import { CompanyLogo } from "@/features/applications/company-logo";
import { notFound } from "next/navigation";
import { prisma } from "@/lib/db/prisma";
import { getPageWorkspaceContext } from "@/lib/workspace/page-context";
import { checkStoredDocument, loadMasterCvText } from "@/features/applications/document-checks";
import { ApplicationDetailClient, type ApplicationDetailView } from "./application-detail-client";

export const dynamic = "force-dynamic";

export async function generateMetadata() {
  return { title: "Application details" };
}

async function loadDetail(applicationId: string): Promise<ApplicationDetailView | null> {
  const ctx = await getPageWorkspaceContext(`/applications/${applicationId}`);
  const workspaceId = ctx.workspaceId;

  const application = await prisma.application.findFirst({
    where: { id: applicationId, workspaceId },
    include: {
      job: true,
      events: { orderBy: { createdAt: "asc" } },
      documents: { orderBy: [{ kind: "asc" }, { version: "desc" }] },
    },
  });
  if (!application) return null;

  const [assessment, masterText] = await Promise.all([
    prisma.matchAnalysis.findFirst({ where: { workspaceId, jobId: application.jobId } }),
    loadMasterCvText(workspaceId),
  ]);

  const latest = new Map<string, (typeof application.documents)[number]>();
  for (const doc of application.documents) {
    if (!latest.has(doc.kind)) latest.set(doc.kind, doc);
  }
  const versionCounts = new Map<string, number>();
  for (const doc of application.documents) {
    versionCounts.set(doc.kind, Math.max(versionCounts.get(doc.kind) ?? 0, doc.version));
  }

  const description =
    application.job.rawPayload && typeof application.job.rawPayload === "object" && !Array.isArray(application.job.rawPayload)
      ? String((application.job.rawPayload as Record<string, unknown>).description ?? "")
      : "";

  return {
    id: application.id,
    status: application.status,
    note: application.note,
    sourceUrl: application.job.sourceUrl,
    appliedAt: application.appliedAt ? application.appliedAt.toISOString() : null,
    job: {
      id: application.job.id,
      title: application.job.title,
      company: application.job.company,
      location: application.job.location,
      description,
    },
    assessment: assessment
      ? {
          score: assessment.score,
          band: assessment.band,
          matched: asStringArray(assessment.matchedJson),
          missing: asStringArray(assessment.missingJson),
          concerns: asStringArray(assessment.concernsJson),
          reasons: asStringArray(assessment.reasonsJson),
        }
      : null,
    events: application.events.map((e) => ({
      id: e.id,
      fromStatus: e.fromStatus,
      toStatus: e.toStatus,
      note: e.note,
      createdAt: e.createdAt.toISOString(),
    })),
    documents: [...latest.values()].map((d) => ({
      id: d.id,
      kind: d.kind,
      version: d.version,
      versionCount: versionCounts.get(d.kind) ?? d.version,
      title: d.title,
      content: d.content,
      updatedAt: d.updatedAt.toISOString(),
      checks: checkStoredDocument(d, masterText, application.job),
    })),
  };
}

function asStringArray(value: unknown): string[] {
  if (Array.isArray(value)) return value.filter((v): v is string => typeof v === "string");
  if (value && typeof value === "object") {
    // Stored as { matched: [...] } / { missing: [...] } / { concerns: [...] } / { reasons: [...] }
    const first = Object.values(value as Record<string, unknown>).find(Array.isArray);
    if (Array.isArray(first)) return first.filter((v): v is string => typeof v === "string");
  }
  return [];
}

export default async function ApplicationDetailRoute({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const detail = await loadDetail(id);
  if (!detail) notFound();
  return (
    <div>
      <Link
        href="/applications"
        className="mb-3 inline-flex items-center gap-1.5 rounded-sm text-[13px] font-medium text-muted-foreground transition-colors hover:text-foreground"
      >
        <ArrowLeft className="size-4" aria-hidden /> Applications
      </Link>
      <div className="mb-5 flex items-start gap-3.5">
        <CompanyLogo name={detail.job.company} className="mt-1 size-10 text-[14px]" />
        <div className="min-w-0">
          <h1 className="text-page-title text-foreground">{detail.job.title}</h1>
          <p className="mt-0.5 text-muted-foreground">
            {detail.job.company}
            {detail.job.location ? ` · ${detail.job.location}` : ""}
          </p>
        </div>
      </div>
      <ApplicationDetailClient initial={detail} />
    </div>
  );
}
