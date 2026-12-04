import { headers } from "next/headers";
import Link from "next/link";
import { notFound } from "next/navigation";
import { prisma } from "@/lib/db/prisma";
import { getWorkspaceContext } from "@/lib/workspace/context";
import { AppLayout } from "@/components/layout";
import { Header } from "@/components/layout/header";
import { ApplicationDetailClient, type ApplicationDetailView } from "./application-detail-client";

export const dynamic = "force-dynamic";

export async function generateMetadata() {
  return { title: "Application details" };
}

async function loadDetail(applicationId: string): Promise<ApplicationDetailView | null> {
  const ctx = await getWorkspaceContext(new Request("http://localhost", { headers: await headers() }));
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

  const assessment = await prisma.matchAnalysis.findFirst({
    where: { workspaceId, jobId: application.jobId },
  });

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
    <AppLayout>
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <Link href="/applications" className="text-sm text-primary underline-offset-4 hover:underline">
            ← Back to applications
          </Link>
        </div>
        <Header title={detail.job.title} description={detail.job.company} />
        <ApplicationDetailClient initial={detail} />
      </div>
    </AppLayout>
  );
}
