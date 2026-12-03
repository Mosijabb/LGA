"use client";

import { useState } from "react";
import { headers } from "next/headers";
import { prisma } from "@/lib/db/prisma";
import { getWorkspaceContext } from "@/lib/workspace/context";
import { AppLayout } from "@/components/layout";
import { Header } from "@/components/layout/header";
import { Section } from "@/components/layout/section";
import { Card, CardBody, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";

export const metadata = { title: "My Matches" };

async function getMatchesData() {
  const ctx = await getWorkspaceContext(headers as unknown as Request);
  const workspaceId = ctx.workspaceId;

  const [matches, jobs] = await Promise.all([
    prisma.matchAnalysis.findMany({
      where: { workspaceId },
      orderBy: { score: "desc" },
      take: 50,
      include: {
        job: {
          select: { id: true, title: true, company: true, location: true },
        },
      },
    }),
    prisma.jobListing.findMany({
      where: { workspaceId },
      take: 50,
      select: { id: true, title: true, company: true },
    }),
  ]);

  return { matches, jobs };
}

export default async function MatchesRoute() {
  const data = await getMatchesData();
  return (
    <AppLayout>
      <MatchesClient initialMatches={data.matches} initialJobs={data.jobs} />
    </AppLayout>
  );
}

interface MatchRow {
  id: string;
  jobId: string;
  jobTitle: string;
  jobCompany: string;
  score: number;
  band: string;
}

function MatchesClient({
  initialMatches,
  initialJobs,
}: {
  initialMatches: any[];
  initialJobs: any[];
}) {
  const [matches, setMatches] = useState<MatchRow[]>(mapMatches(initialMatches, initialJobs));

  return (
    <div className="space-y-6">
      <Header title="My Matches" description="Ranked opportunities with match explanations." />

      <Section title="Ranked Opportunities" description={`${matches.length} matches found`}>
        <div className="rounded-md border border-border bg-surface overflow-hidden">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-border bg-surface-secondary text-left text-xs text-muted-foreground">
                <th className="px-4 py-3 font-medium">Job</th>
                <th className="px-4 py-3 font-medium">Company</th>
                <th className="px-4 py-3 font-medium text-right">Score</th>
                <th className="px-4 py-3 font-medium text-right">Band</th>
              </tr>
            </thead>
            <tbody>
              {matches.map((m) => (
                <tr key={m.id} className="border-b border-border">
                  <td className="px-4 py-3 font-medium">{m.jobTitle}</td>
                  <td className="px-4 py-3">{m.jobCompany}</td>
                  <td className="px-4 py-3 text-right font-medium">{m.score}</td>
                  <td className="px-4 py-3 text-right">
                    <Badge variant="neutral" className="text-xs">{m.band}</Badge>
                  </td>
                </tr>
              ))}
              {matches.length === 0 && (
                <tr>
                  <td colSpan={4} className="px-4 py-8 text-center text-muted-foreground text-sm">
                    No matches yet. Run a search to generate match analyses.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </Section>
    </div>
  );
}

function mapMatches(matches: any[], jobs: any[]): MatchRow[] {
  const jobMap = new Map(jobs.map((j) => [j.id, j]));
  return matches.map((m) => {
    const job = jobMap.get(m.jobId);
    return {
      id: m.id,
      jobId: m.jobId,
      jobTitle: job?.title ?? "Unknown",
      jobCompany: job?.company ?? "Unknown",
      score: m.score,
      band: m.band,
    };
  });
}