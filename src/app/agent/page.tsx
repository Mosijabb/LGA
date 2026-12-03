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
import { Bot, Play, Stop, RefreshCw } from "lucide-react";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

export const metadata = { title: "AI Agent" };

async function getAgentData() {
  const ctx = await getWorkspaceContext(headers as unknown as Request);
  const workspaceId = ctx.workspaceId;

  const [runs, providers] = await Promise.all([
    prisma.agentRun.findMany({
      where: { workspaceId },
      orderBy: { createdAt: "desc" },
      take: 10,
    }),
    prisma.providerAccount.findMany({
      where: { workspaceId },
    }),
  ]);

  return { runs, providers };
}

export default async function AgentRoute() {
  const data = await getAgentData();
  return (
    <AppLayout>
      <AgentClient initialRuns={data.runs} initialProviders={data.providers} />
    </AppLayout>
  );
}

function AgentClient({ initialRuns, initialProviders }: { initialRuns: any[]; initialProviders: any[] }) {
  const [runs, setRuns] = useState(initialRuns);
  const [isRunning, setIsRunning] = useState(false);
  const [searchProfileId, setSearchProfileId] = useState<string | null>(null);
  const [sourceIds, setSourceIds] = useState<string[]>([]);

  async function handleStartAgent() {
    setIsRunning(true);
    try {
      const res = await fetch("/api/search/run", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          profileId: searchProfileId || undefined,
          sourceIds: sourceIds.length > 0 ? sourceIds : undefined,
        }),
      });
      if (res.ok) {
        const data = await res.json();
        toast.success(`Agent run started: ${data.data.runId}`);
      } else {
        toast.error("Failed to start agent run");
      }
    } catch {
      toast.error("Failed to start agent run");
    } finally {
      setIsRunning(false);
    }
  }

  async function handleStopAgent() {
    setIsRunning(false);
    toast.info("Agent run stopped");
  }

  return (
    <div className="space-y-6">
      <Header title="AI Agent" description="Configure and run automated job search agents." />

      <Section title="Agent Configuration" description="Set up your automated search.">
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <div className="space-y-2">
            <label className="text-sm font-medium text-foreground">Search Profile</label>
            <Select value={searchProfileId ?? ""} onValueChange={(v) => setSearchProfileId(v || null)}>
              <SelectTrigger>
                <SelectValue>{searchProfileId ?? "None (manual)"}</SelectValue>
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="">None (manual)</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-2">
            <label className="text-sm font-medium text-foreground">Job Sources</label>
            <div className="flex flex-wrap gap-2">
              {initialProviders.map((p) => (
                <button
                  key={p.id}
                  onClick={() => {
                    setSourceIds((prev) =>
                      prev.includes(p.id) ? prev.filter((id) => id !== p.id) : [...prev, p.id]
                    );
                  }}
                  className={`px-3 py-1.5 rounded-md text-sm border transition-colors ${
                    sourceIds.includes(p.id)
                      ? "bg-primary text-primary-foreground border-primary"
                      : "border-border bg-surface text-muted-foreground hover:bg-surface-secondary"
                  }`}
                >
                  {p.name}
                </button>
              ))}
            </div>
          </div>
        </div>
      </Section>

      <div className="flex gap-4">
        <Button
          onClick={handleStartAgent}
          disabled={isRunning}
          loading={isRunning}
        >
          {isRunning ? (
            <>
              <Stop className="size-4 mr-2" /> Stop
            </>
          ) : (
            <>
              <Play className="size-4 mr-2" /> Start Agent
            </>
          )}
        </Button>
        <Button variant="outline" onClick={() => {}} disabled={isRunning}>
          <RefreshCw className="size-4 mr-2" /> Refresh
        </Button>
      </div>

      <Section title="Execution History" description="Recent agent runs.">
        <div className="rounded-md border border-border bg-surface overflow-hidden">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-border bg-surface-secondary text-left text-xs text-muted-foreground">
                <th className="px-4 py-3 font-medium">Run ID</th>
                <th className="px-4 py-3 font-medium">Status</th>
                <th className="px-4 py-3 font-medium text-right">Items</th>
                <th className="px-4 py-3 font-medium text-right">Started</th>
              </tr>
            </thead>
            <tbody>
              {runs.map((run) => (
                <tr key={run.id} className="border-b border-border">
                  <td className="px-4 py-3 font-medium text-xs font-mono">
                    {run.id.slice(0, 8)}…
                  </td>
                  <td className="px-4 py-3">
                    <Badge variant="neutral" className="text-xs">{run.status}</Badge>
                  </td>
                  <td className="px-4 py-3 text-right">{run.totalItems ?? 0}</td>
                  <td className="px-4 py-3 text-right text-xs text-muted-foreground">
                    {new Date(run.createdAt).toLocaleString()}
                  </td>
                </tr>
              ))}
              {runs.length === 0 && (
                <tr>
                  <td colSpan={4} className="px-4 py-8 text-center text-muted-foreground text-sm">
                    No agent runs yet. Start your first search.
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