"use client";

import { useState } from "react";
import { Header } from "@/components/layout/header";
import { Section } from "@/components/layout/section";
import { Card, CardBody, CardHeader, CardFooter } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import Link from "next/link";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { EmptyState } from "@/components/feedback/empty-state";
import { Label } from "@/components/ui/label";
import { ChevronRight, Check, ExternalLink, ShieldAlert } from "lucide-react";

interface MatchRow {
  id: string;
  jobId: string;
  jobTitle: string;
  jobCompany: string;
  jobLocation: string | null;
  score: number;
  band: string;
  breakdown: Record<string, number>;
  reasons: string[];
  matched: string[];
  missing: string[];
  concerns: string[];
  dimensions: Array<{
    key: string;
    label: string;
    score: number;
    weight: number;
    contribution: number;
    evidence: string[];
  }>;
  sourceUrl: string | null;
  sourceName: string | null;
}

interface BandFilter {
  value: string;
  label: string;
  color: "neutral" | "primary" | "success" | "warning" | "danger";
}

const BAND_FILTERS: BandFilter[] = [
  { value: "STRONG", label: "Strong (75+)", color: "success" },
  { value: "GOOD", label: "Good (60-74)", color: "primary" },
  { value: "POSSIBLE", label: "Possible (40-59)", color: "warning" },
  { value: "POOR", label: "Poor (<40)", color: "neutral" },
];

const BAND_VARIANT: Record<string, "neutral" | "primary" | "success" | "warning" | "danger"> = {
  STRONG: "success",
  GOOD: "primary",
  POSSIBLE: "warning",
  POOR: "neutral",
};

export function MatchesClient({
  initialMatches,
  initialJobs,
}: {
  initialMatches: any[];
  initialJobs: any[];
}) {
  const [matches] = useState<MatchRow[]>(mapMatches(initialMatches, initialJobs));
  const [bandFilter, setBandFilter] = useState<string>("ALL");
  const [sortBy, setSortBy] = useState<"score" | "company">("score");
  const [selectedMatch, setSelectedMatch] = useState<MatchRow | null>(null);

  const filtered = matches.filter(
    (m) => bandFilter === "ALL" || m.band === bandFilter
  );

  const sorted = [...filtered].sort((a, b) => {
    if (sortBy === "score") return b.score - a.score;
    return a.jobCompany.localeCompare(b.jobCompany);
  });

  return (
    <div className="space-y-6">
      <Header title="My Matches" description="Ranked opportunities with match explanations." />

      <Section
        title="Ranked Opportunities"
        description={`${sorted.length} matches found`}
        actions={
          <div className="flex items-center gap-2">
            <Label htmlFor="band-filter">Filter by band</Label>
            <Select
              value={bandFilter}
              onValueChange={(v) => setBandFilter(v)}
            >
              <SelectTrigger id="band-filter" className="w-24">
                <SelectValue>{bandFilter}</SelectValue>
              </SelectTrigger>
              <SelectContent>
                <SelectItem key="ALL" value="ALL">
                  All bands
                </SelectItem>
                {BAND_FILTERS.map((f) => (
                  <SelectItem key={f.value} value={f.value}>
                    {f.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Label htmlFor="sort-by">Sort by</Label>
            <Select
              value={sortBy}
              onValueChange={(v) => setSortBy(v as "score" | "company")}
            >
              <SelectTrigger id="sort-by" className="w-24">
                <SelectValue>{sortBy === "score" ? "Match score" : "Company"}</SelectValue>
              </SelectTrigger>
              <SelectContent>
                <SelectItem key="score" value="score">
                  Match score
                </SelectItem>
                <SelectItem key="company" value="company">
                  Company
                </SelectItem>
              </SelectContent>
            </Select>
          </div>
        }
      >
        {sorted.length === 0 ? (
          <EmptyState
            title="No matches found"
            description="Run a discovery search to generate match analyses."
            action={
              <Button onClick={() => {}} variant="outline">
                <ChevronRight className="size-4 mr-2" /> Go to Discover
              </Button>
            }
          />
        ) : (
          <div className="rounded-md border border-border bg-surface overflow-hidden">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-border bg-surface-secondary text-left text-xs text-muted-foreground">
                  <th className="px-4 py-3 font-medium">Job</th>
                  <th className="px-4 py-3 font-medium">Company</th>
                  <th className="px-4 py-3 font-medium text-right">Score</th>
                  <th className="px-4 py-3 font-medium text-right">Band</th>
                  <th className="px-4 py-3 font-medium text-right">Actions</th>
                </tr>
              </thead>
              <tbody>
                {sorted.map((m) => (
                  <tr
                    key={m.id}
                    className="border-b border-border cursor-pointer hover:bg-surface-secondary/50 transition-colors"
                    onClick={() => setSelectedMatch(m)}
                  >
                    <td className="px-4 py-3 font-medium">{m.jobTitle}</td>
                    <td className="px-4 py-3">{m.jobCompany}</td>
                    <td className="px-4 py-3 text-right font-medium">{m.score}</td>
                    <td className="px-4 py-3 text-right">
                      <Badge variant={BAND_VARIANT[m.band]} className="text-xs">
                        {m.band}
                      </Badge>
                    </td>
                    <td className="px-4 py-3 text-right">
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={(e) => {
                          e.stopPropagation();
                          setSelectedMatch(m);
                        }}
                      >
                        <ChevronRight className="size-3 mr-1" /> Open
                      </Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Section>

      {selectedMatch && (
        <MatchDetail
          match={selectedMatch}
          onClose={() => setSelectedMatch(null)}
        />
      )}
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
      jobLocation: job?.location ?? null,
      score: m.score,
      band: m.band,
      breakdown: m.breakdownJson ?? {},
      reasons: m.reasonsJson ?? [],
      matched: m.matchedJson ?? [],
      missing: m.missingJson ?? [],
      concerns: m.concernsJson ?? [],
      dimensions: m.breakdownJson ? Object.entries(m.breakdownJson).map(([key, value]) => ({
        key,
        label: key.charAt(0).toUpperCase() + key.slice(1),
        score: typeof value === "number" ? value : 0,
        weight: 0,
        contribution: 0,
        evidence: [],
      })) : [],
      sourceUrl: job?.sourceUrl ?? null,
      sourceName: job?.source?.name ?? null,
    };
  });
}

function MatchDetail({
  match,
  onClose,
}: {
  match: MatchRow;
  onClose: () => void;
}) {
  return (
    <Card className="h-full">
      <CardHeader className="flex items-start justify-between gap-2 pb-2">
        <div>
          <Button variant="ghost" size="icon" onClick={onClose}>
            <ChevronRight className="size-4" />
          </Button>
          <h2 className="text-lg font-semibold text-foreground">{match.jobTitle}</h2>
          <p className="text-sm text-muted-foreground">{match.jobCompany}</p>
        </div>
        <div className="text-right">
          <div className="text-2xl font-bold text-foreground">{match.score}</div>
          <Badge variant={BAND_VARIANT[match.band]} className="mt-1">
            {match.band}
          </Badge>
        </div>
      </CardHeader>
      <CardBody className="space-y-6">
        {/* Score breakdown */}
        <Section title="Score Breakdown" description="How each dimension contributed to the match score.">
          <div className="grid grid-cols-1 gap-3">
            {match.dimensions.map((d) => (
              <div key={d.key} className="flex items-center justify-between p-3 rounded-md border border-border bg-surface-secondary/50">
                <div>
                  <div className="flex items-center gap-2 text-sm font-medium text-foreground">
                    {d.label}
                    <span className="text-xs text-muted-foreground">({Math.round(d.weight * 100)}% weight)</span>
                  </div>
                  <div className="w-full bg-border rounded-full h-1.5 mt-1">
                    <div
                      className="bg-primary h-1.5 rounded-full"
                      style={{ width: `${Math.round(d.score * 100)}%` }}
                    />
                  </div>
                </div>
                <span className="text-right text-sm font-mono font-medium text-foreground">
                  {Math.round(d.score * 100)}%
                </span>
              </div>
            ))}
          </div>
        </Section>

        {/* Matched skills */}
        <Section title="Matched Skills" description="Skills your profile demonstrates for this role.">
          <div className="flex flex-wrap gap-2">
            {match.matched.length > 0 ? (
              match.matched.map((skill) => (
                <Badge key={skill} variant="success" className="text-xs">
                  {skill}
                </Badge>
              ))
            ) : (
              <p className="text-sm text-muted-foreground">No matched skills identified.</p>
            )}
          </div>
        </Section>

        {/* Missing skills */}
        <Section title="Missing Skills" description="Skills mentioned in the job that are not in your profile.">
          <div className="flex flex-wrap gap-2">
            {match.missing.length > 0 ? (
              match.missing.map((skill) => (
                <Badge key={skill} variant="warning" className="text-xs">
                  {skill}
                </Badge>
              ))
            ) : (
              <p className="text-sm text-muted-foreground">No missing skills identified.</p>
            )}
          </div>
        </Section>

        {/* Concerns */}
        <Section title="Concerns" description="Potential risks or gaps to consider before applying.">
          <div className="space-y-2">
            {match.concerns.length > 0 ? (
              match.concerns.map((concern, i) => (
                <div key={i} className="flex items-start gap-2 p-3 rounded-md border border-warning/30 bg-warning/5">
                  <ShieldAlert className="size-4 text-warning mt-0.5" />
                  <p className="text-sm text-muted-foreground">{concern}</p>
                </div>
              ))
            ) : (
              <p className="text-sm text-muted-foreground">No concerns identified.</p>
            )}
          </div>
        </Section>

        {/* Reasons */}
        <Section title="Why this score" description="Explanation of how the match score was determined.">
          <div className="space-y-2">
            {match.reasons.length > 0 ? (
              match.reasons.map((reason, i) => (
                <div key={i} className="flex items-start gap-2 p-3 rounded-md border border-border bg-surface-secondary/50">
                  <Check className="size-4 text-primary mt-0.5" />
                  <p className="text-sm text-muted-foreground">{reason}</p>
                </div>
              ))
            ) : (
              <p className="text-sm text-muted-foreground">No explanation available.</p>
            )}
          </div>
        </Section>

        {/* Job link */}
        {match.sourceUrl && (
          <Section title="Original Posting">
            <CardBody className="p-4">
              <Button
                asChild
                variant="outline"
                className="w-full justify-start"
              >
                <Link href={match.sourceUrl} target="_blank" rel="noopener noreferrer" className="flex items-center gap-2">
                  <ExternalLink className="size-4" /> Apply on source site
                </Link>
              </Button>
            </CardBody>
          </Section>
        )}
      </CardBody>
      <CardFooter className="flex justify-between items-center pt-4 border-t border-border">
        <Button variant="outline" onClick={onClose}>
          Back to matches
        </Button>
      </CardFooter>
    </Card>
  );
}
