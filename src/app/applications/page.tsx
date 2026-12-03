"use client";

import { headers } from "next/headers";
import { prisma } from "@/lib/db/prisma";
import { getWorkspaceContext } from "@/lib/workspace/context";
import { AppLayout } from "@/components/layout";
import { Header } from "@/components/layout/header";
import { Section } from "@/components/layout/section";
import { Card, CardBody, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { useState } from "react";
import { toast } from "@/lib/feedback/toast";
import { Kanban, List } from "lucide-react";

export const metadata = { title: "Applications" };

const STATUS_COLUMNS = [
  { id: "DISCOVERED", label: "Discovered", color: "neutral" },
  { id: "INTERESTED", label: "Interested", color: "primary" },
  { id: "PREPARING", label: "Preparing", color: "warning" },
  { id: "READY_TO_APPLY", label: "Ready to Apply", color: "blue" },
  { id: "APPLIED", label: "Applied", color: "blue" },
  { id: "ASSESSMENT", label: "Assessment", color: "primary" },
  { id: "INTERVIEW", label: "Interview", color: "purple" },
  { id: "OFFER", label: "Offer", color: "success" },
  { id: "REJECTED", label: "Rejected", color: "danger" },
  { id: "ARCHIVED", label: "Archived", color: "neutral" },
];

async function getApplicationsData() {
  const ctx = await getWorkspaceContext(headers as unknown as Request);
  const workspaceId = ctx.workspaceId;

  const [applications] = await Promise.all([
    prisma.application.findMany({
      where: { workspaceId },
      orderBy: { updatedAt: "desc" },
      take: 100,
      include: {
        job: {
          select: { id: true, title: true, company: true },
        },
      },
    }),
  ]);

  return { applications };
}

export default async function ApplicationsRoute() {
function ApplicationsClient({ initialApplications }: { initialApplications: any[] }) {
  const [applications, setApplications] = useState<ApplicationRow[]>(
    initialApplications.map((a) => ({
      id: a.id,
      jobId: a.jobId,
      jobTitle: a.job?.title ?? "Unknown",
      jobCompany: a.job?.company ?? "Unknown",
      status: a.status,
      note: a.note,
      updatedAt: a.updatedAt,
    }))
  );
  const [view, setView] = useState<"kanban" | "table">("kanban");

  const columns = STATUS_COLUMNS.reduce<Record<string, ApplicationRow[]>>((acc, col) => {
    acc[col.id] = applications.filter((a) => a.status === col.id);
    return acc;
  }, {} as Record<string, ApplicationRow[]>);

  async function handleStatusChange(applicationId: string, newStatus: string) {
    try {
      const res = await fetch("/api/applications", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ applicationId, status: newStatus }),
      });
      if (res.ok) {
        setApplications((prev) =>
          prev.map((a) => (a.id === applicationId ? { ...a, status: newStatus } : a))
        );
        toast.success("Status updated");
      } else {
        toast.error("Failed to update status");
      }
    } catch {
      toast.error("Failed to update status");
    }
  }

  return (
    <div className="space-y-6">
      <Header title="Applications" description="Manage your job applications pipeline." />

      <div className="flex items-center justify-between">
        <Button
          onClick={() => setView("kanban")}
          variant={view === "kanban" ? "primary" : "outline"}
          size="sm"
        >
          <Kanban className="size-4 mr-2" /> Kanban
        </Button>
        <Button
          onClick={() => setView("table")}
          variant={view === "table" ? "primary" : "outline"}
          size="sm"
        >
          <List className="size-4 mr-2" /> Table
        </Button>
      </div>

      {view === "kanban" ? (
        <Section title="Pipeline" description="Click an application to advance its status.">
          <div className="flex flex-col gap-4 overflow-x-auto">
            <div className="inline-flex gap-3">
              {STATUS_COLUMNS.map((col) => {
                const items = columns[col.id] ?? [];
                return (
                  <Card key={col.id} className="w-72 flex flex-col">
                    <CardHeader className="pb-2">
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-1">
                          <Badge variant={col.color} className="text-xs uppercase">
                            {col.label}
                          </Badge>
                          <span className="text-xs font-medium text-muted-foreground">
                            {items.length}
                          </span>
                        </div>
                      </div>
                    </CardHeader>
                    <CardBody className="flex-1 flex flex-col gap-2 p-2 min-h-[400px]">
                      {items.length === 0 ? (
                        <div className="text-xs text-muted-foreground text-center py-4">
                          Empty
                        </div>
                      ) : (
                        items.map((app) => (
                          <div
                            key={app.id}
                            className="p-3 rounded-md border border-border bg-surface-secondary cursor-pointer hover:bg-surface-secondary/50 transition-colors"
                            onClick={() => {
                              const next = getNextStatus(app.status);
                              handleStatusChange(app.id, next);
                            }}
                          >
                            <div className="font-medium text-sm">{app.jobTitle}</div>
                            <div className="text-xs text-muted-foreground">{app.jobCompany}</div>
                            {app.note && (
                              <div className="text-xs text-muted-foreground mt-1 line-clamp-2">
                                {app.note}
                              </div>
                            )}
                          </div>
                        ))
                      )}
                    </CardBody>
                  </Card>
                );
              })}
            </div>
          </div>
        </Section>
      ) : (
        <Section title="Table View" description="All applications in list form.">
          <div className="rounded-md border border-border bg-surface overflow-hidden">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-border bg-surface-secondary text-left text-xs text-muted-foreground">
                  <th className="px-4 py-3 font-medium">Job</th>
                  <th className="px-4 py-3 font-medium">Company</th>
                  <th className="px-4 py-3 font-medium">Status</th>
                  <th className="px-4 py-3 font-medium text-right">Updated</th>
                </tr>
              </thead>
              <tbody>
                {applications.map((app) => (
                  <tr key={app.id} className="border-b border-border">
                    <td className="px-4 py-3 font-medium">{app.jobTitle}</td>
                    <td className="px-4 py-3">{app.jobCompany}</td>
                    <td className="px-4 py-3">
                      <Badge variant="neutral" className="text-xs">
                        {app.status}
                      </Badge>
                    </td>
                    <td className="px-4 py-3 text-right text-xs text-muted-foreground">
                      {new Date(app.updatedAt).toLocaleDateString()}
                    </td>
                  </tr>
                ))}
                {applications.length === 0 && (
                  <tr>
                    <td colSpan={4} className="px-4 py-8 text-center text-muted-foreground text-sm">
                      No applications yet.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </Section>
      )}
    </div>
  );
}

function getNextStatus(current: string): string {
  const order = STATUS_COLUMNS.map((c) => c.id);
  const idx = order.indexOf(current);
  if (idx === -1 || idx === order.length - 1) return current;
  return order[idx + 1];
}
  const data = await getApplicationsData();
  return (
    <AppLayout>
      <ApplicationsClient initialApplications={data.applications} />
    </AppLayout>
  );
}

interface ApplicationRow {
  id: string;
  jobId: string;
  jobTitle: string;
  jobCompany: string;
  status: string;
  note: string | null;
  updatedAt: Date;
}