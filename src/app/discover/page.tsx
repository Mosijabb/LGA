"use client";

import { headers } from "next/headers";
import { prisma } from "@/lib/db/prisma";
import { getWorkspaceContext } from "@/lib/workspace/context";
import { AppLayout } from "@/components/layout";
import { Header } from "@/components/layout/header";
import { Section } from "@/components/layout/section";
import { Card, CardBody, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Search, RefreshCw, ChevronRight } from "lucide-react";
import { useState } from "react";
import { toast } from "@/lib/feedback/toast";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

export const metadata = { title: "Discover Jobs" };

async function getDiscoverData() {
  const ctx = await getWorkspaceContext(headers as unknown as Request);
  const workspaceId = ctx.workspaceId;

  const [jobs] = await Promise.all([
    prisma.jobListing.findMany({
      where: { workspaceId },
      orderBy: { firstSeenAt: "desc" },
      take: 50,
      include: {
        matches: { orderBy: { score: "desc" }, take: 1 },
        source: { select: { id: true, kind: true, name: true } },
      },
    }),
  ]);

  return { jobs };
}

export default async function DiscoverRoute() {
  const data = await getDiscoverData();
  return (
    <AppLayout>
      <DiscoverClient initialJobs={data.jobs} />
    </AppLayout>
  );
}

function DiscoverClient({ initialJobs }: { initialJobs: any[] }) {
  const [jobs, setJobs] = useState<JobRow[]>(mapJobs(initialJobs));
  const [selectedJob, setSelectedJob] = useState<JobRow | null>(null);
  const [query, setQuery] = useState("");
  const [minScore, setMinScore] = useState(0);
  const [loading, setLoading] = useState(false);

  const filtered = jobs.filter(
    (j) =>
      j.score >= minScore &&
      (query === "" ||
        j.title.toLowerCase().includes(query.toLowerCase()) ||
        j.company.toLowerCase().includes(query.toLowerCase()))
  );

  async function handleStartSearch() {
    setLoading(true);
    try {
      const res = await fetch("/api/search/run", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({}),
      });
      if (res.ok) {
        const data = await res.json();
        toast.success(`Search started: ${data.data.runId}`);
      } else {
        toast.error("Failed to start search");
      }
    } catch {
      toast.error("Failed to start search");
    } finally {
      setLoading(false);
    }
  }

  async function handleRefresh() {
    setLoading(true);
    try {
      const res = await fetch("/api/jobs", {
        headers: { "Content-Type": "application/json" },
      });
      if (res.ok) {
        const data = await res.json();
        setJobs(mapJobs(data.data.jobs));
      }
    } catch {
      toast.error("Failed to refresh jobs");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="space-y-6">
      <Header title="Discover Jobs" description="Find and evaluate new opportunities." />

      <Section title="Search Controls" actions={
        <div className="flex items-center gap-2">
          <Input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search jobs or companies…"
            className="w-64"
          />
          <Button onClick={handleStartSearch} disabled={loading} loading={loading}>
            <Search className="size-4 mr-2" /> Start Search
          </Button>
          <Button variant="outline" onClick={handleRefresh} disabled={loading}>
            <RefreshCw className="size-4 mr-2" /> Refresh
          </Button>
        </div>
      }>
        <div className="flex items-center gap-4">
          <Label htmlFor="min-score">Min match score</Label>
          <Select value={minScore.toString()} onValueChange={(v) => setMinScore(Number(v))}>
            <SelectTrigger id="min-score" className="w-20">
              <SelectValue>{minScore}</SelectValue>
            </SelectTrigger>
            <SelectContent>
              {[0, 20, 40, 60, 80].map((s) => (
                <SelectItem key={s} value={s.toString()}>
                  {s}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </Section>

      <div className="flex flex-col lg:flex-row gap-6">
        <div className="flex-1 min-w-0">
          <Section title="Results" description={`${filtered.length} jobs found`}>
            <div className="rounded-md border border-border bg-surface overflow-hidden">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-border bg-surface-secondary text-left text-xs text-muted-foreground">
                    <th className="px-4 py-3 font-medium">Title</th>
                    <th className="px-4 py-3 font-medium">Company</th>
                    <th className="px-4 py-3 font-medium text-right">Score</th>
                    <th className="px-4 py-3 font-medium text-right">Band</th>
                  </tr>
                </thead>
                <tbody>
                  {filtered.map((job) => (
                    <tr
                      key={job.id}
                      className="border-b border-border cursor-pointer hover:bg-surface-secondary/50 transition-colors"
                      onClick={() => setSelectedJob(job)}
                    >
                      <td className="px-4 py-3 font-medium">{job.title}</td>
                      <td className="px-4 py-3">{job.company}</td>
                      <td className="px-4 py-3 text-right font-medium">
                        {job.score}
                      </td>
                      <td className="px-4 py-3 text-right">
                        <Badge variant="neutral" className="text-xs">
                          {job.band}
                        </Badge>
                      </td>
                    </tr>
                  ))}
                  {filtered.length === 0 && (
                    <tr>
                      <td colSpan={4} className="px-4 py-8 text-center text-muted-foreground text-sm">
                        No matching jobs.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </Section>
        </div>

        <div className="lg:w-[400px] flex-shrink-0">
          {selectedJob ? (
            <JobDetail job={selectedJob} onClose={() => setSelectedJob(null)} />
          ) : (
            <EmptyDetail />
          )}
        </div>
      </div>
    </div>
  );
}

function mapJobs(rows: any[]): JobRow[] {
  return rows.map((j) => ({
    id: j.id,
    title: j.title,
    company: j.company,
    location: j.location,
    salaryMin: j.salaryMin,
    salaryMax: j.salaryMax,
    currency: j.currency,
    employmentType: j.employmentType,
    firstSeenAt: j.firstSeenAt,
    score: j.matches?.[0]?.score ?? 0,
    band: j.matches?.[0]?.band ?? "—",
    source: j.source,
  }));
}

function JobDetail({ job, onClose }: { job: JobRow; onClose: () => void }) {
  return (
    <Card className="h-full">
      <CardHeader className="flex items-start justify-between gap-2 pb-2">
        <div>
          <Button variant="ghost" size="icon" onClick={onClose}>
            <ChevronRight className="size-4" />
          </Button>
          <h2 className="text-lg font-semibold text-foreground">{job.title}</h2>
          <p className="text-sm text-muted-foreground">{job.company}</p>
        </div>
      </CardHeader>
      <CardBody className="space-y-4">
        <div className="flex items-center gap-2">
          <Badge variant="neutral">{job.band}</Badge>
          <span className="text-xs font-mono text-muted-foreground">Score: {job.score}</span>
        </div>
        {job.source && (
          <div className="flex items-center gap-2 text-xs text-muted-foreground">
            <span>Source:</span> <span>{job.source.name}</span>
          </div>
        )}
        <p className="text-sm text-muted-foreground">
          {job.location ?? "Location not specified"}
        </p>
        <div className="flex items-center justify-between pt-2 border-t border-border">
          <Button onClick={() => {}}>Save</Button>
          <Button variant="outline" onClick={() => {}}>Dismiss</Button>
        </div>
      </CardBody>
    </Card>
  );
}

function EmptyDetail() {
  return (
    <Card className="h-full flex flex-col items-center justify-center text-center p-8">
      <Search className="size-12 text-muted-foreground mb-4" />
      <h3 className="font-semibold text-foreground">Select a job</h3>
      <p className="text-sm text-muted-foreground mt-2">
        Click a job in the results to view details.
      </p>
    </Card>
  );
}