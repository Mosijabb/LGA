import { headers } from "next/headers";
import { prisma } from "@/lib/db/prisma";
import { getWorkspaceContext } from "@/lib/workspace/context";
import { AppLayout } from "@/components/layout";
import { Header } from "@/components/layout/header";
import { Section } from "@/components/layout/section";
import { Card, CardBody, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";

export const metadata = { title: "Settings" };
export const dynamic = "force-dynamic";

interface ProviderAccount {
  id: string;
  provider: string;
  name: string;
  baseUrl: string | null;
  secretHint: string | null;
  enabled: boolean;
  defaultModel: string | null;
}

interface Connection {
  id: string;
  providerType: string;
  name: string;
  endpoint: string | null;
  enabled: boolean;
  secretHint: string | null;
  lastSyncedAt: Date | null;
  lastError: string | null;
}

async function getSettingsData() {
  const ctx = await getWorkspaceContext(headers as unknown as Request);
  const workspaceId = ctx.workspaceId;

  const [providers, connections] = await Promise.all([
    prisma.providerAccount.findMany({
      where: { workspaceId },
    }),
    prisma.integrationConnection.findMany({
      where: { workspaceId },
    }),
  ]);

  return { providers, connections };
}

export default async function SettingsRoute() {
  const data = await getSettingsData();
  return (
    <AppLayout>
      <SettingsClient initialProviders={data.providers} initialConnections={data.connections} />
    </AppLayout>
  );
}

function SettingsClient({
  initialProviders,
  initialConnections,
}: {
  initialProviders: any[];
  initialConnections: any[];
}) {
  const [activeTab, setActiveTab] = useState("providers");
  const [providers, setProviders] = useState(initialProviders);
  const [connections, setConnections] = useState(initialConnections);
  const [newProviderName, setNewProviderName] = useState("");
  const [newProviderSecret, setNewProviderSecret] = useState("");

  const tabs = [
    { id: "providers", label: "AI Providers", icon: Bot },
    { id: "connections", label: "Job Sources", icon: Database },
    { id: "models", label: "Model Catalog", icon: ShieldCheck },
    { id: "preferences", label: "Preferences", icon: Mail },
  ];

  async function handleAddProvider() {
    try {
      const res = await fetch("/api/settings/providers", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          provider: "openrouter",
          name: newProviderName,
          secret: newProviderSecret,
          enabled: true,
        }),
      });
      if (res.ok) {
        const data = await res.json();
        setProviders([...providers, data.data.account]);
        setNewProviderName("");
        setNewProviderSecret("");
        toast.success("Provider added");
      } else {
        toast.error("Failed to add provider");
      }
    } catch {
      toast.error("Failed to add provider");
    }
  }

  async function handleTestConnection(id: string) {
    try {
      const res = await fetch("/api/settings/connections/test", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id }),
      });
      if (res.ok) {
        toast.success("Connection successful");
      } else {
        toast.error("Connection failed");
      }
    } catch {
      toast.error("Connection failed");
    }
  }

  return (
    <div className="space-y-6">
      <Header title="Settings" description="Configure AI providers, job sources, and preferences." />

      <div className="flex gap-1">
        {tabs.map((tab) => (
          <Button
            key={tab.id}
            onClick={() => setActiveTab(tab.id)}
            variant={activeTab === tab.id ? "primary" : "outline"}
            size="sm"
          >
            <tab.icon className="size-4 mr-2" />
            {tab.label}
          </Button>
        ))}
      </div>

      {activeTab === "providers" && (
        <Section title="AI Providers" description="Manage encrypted provider credentials.">
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {providers.map((p: ProviderAccount) => (
              <Card key={p.id}>
                <CardBody className="px-4 py-3">
                  <div className="flex items-start justify-between gap-2 mb-3">
                    <div>
                      <h3 className="font-semibold text-foreground">{p.name}</h3>
                      <p className="text-xs text-muted-foreground">{p.provider}</p>
                    </div>
                    <Switch checked={p.enabled} onCheckedChange={() => {}} />
                  </div>
                  <p className="text-sm text-muted-foreground mb-3">
                    Secret: {p.secretHint ?? "••••••••"}
                  </p>
                  <p className="text-xs text-muted-foreground">
                    Default model: {p.defaultModel ?? "—"}
                  </p>
                </CardBody>
              </Card>
            ))}
            <Card className="flex flex-col items-center justify-center p-8 border-dashed">
              <div className="space-y-2">
                <Input
                  value={newProviderName}
                  onChange={(e) => setNewProviderName(e.target.value)}
                  placeholder="Provider name (e.g. OpenRouter)"
                />
                <Input
                  type="password"
                  value={newProviderSecret}
                  onChange={(e) => setNewProviderSecret(e.target.value)}
                  placeholder="API key"
                />
                <Button onClick={handleAddProvider}>Add Provider</Button>
              </div>
            </Card>
          </div>
        </Section>
      )}

      {activeTab === "connections" && (
        <Section title="Job Sources" description="Configure job board and API connections.">
          <div className="space-y-4">
            {connections.map((c: Connection) => (
              <Card key={c.id}>
                <CardBody className="px-4 py-3">
                  <div className="flex items-start justify-between gap-2 mb-3">
                    <div>
                      <h3 className="font-semibold text-foreground">{c.name}</h3>
                      <p className="text-xs text-muted-foreground">{c.providerType}</p>
                    </div>
                    <Switch checked={c.enabled} onCheckedChange={() => {}} />
                  </div>
                  <div className="flex items-center gap-2 mb-3">
                    <Button variant="outline" size="sm" onClick={() => handleTestConnection(c.id)}>
                      Test
                    </Button>
                    {c.lastError && (
                      <Badge variant="danger" className="text-xs">{c.lastError}</Badge>
                    )}
                  </div>
                  <p className="text-xs text-muted-foreground">
                    Endpoint: {c.endpoint ?? "—"}
                  </p>
                </CardBody>
              </Card>
            ))}
          </div>
        </Section>
      )}

      {activeTab === "models" && (
        <Section title="Model Catalog" description="Configure task-specific model routing.">
          <p className="text-sm text-muted-foreground">
            Assign models to tasks (discover, match, prepare, etc.). Models are resolved
            at runtime from your configured provider accounts.
          </p>
          <div className="rounded-md border border-border bg-surface overflow-hidden">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-border bg-surface-secondary text-left text-xs text-muted-foreground">
                  <th className="px-4 py-3 font-medium">Task</th>
                  <th className="px-4 py-3 font-medium">Model</th>
                  <th className="px-4 py-3 font-medium text-right">Provider</th>
                </tr>
              </thead>
              <tbody>
                <tr className="border-b border-border">
                  <td className="px-4 py-3">Job Discovery</td>
                  <td className="px-4 py-3">—</td>
                  <td className="px-4 py-3 text-right text-muted-foreground text-xs">Not configured</td>
                </tr>
                <tr className="border-b border-border">
                  <td className="px-4 py-3">Matching</td>
                  <td className="px-4 py-3">—</td>
                  <td className="px-4 py-3 text-right text-muted-foreground text-xs">Not configured</td>
                </tr>
                <tr className="border-b border-border">
                  <td className="px-4 py-3">Document Prep</td>
                  <td className="px-4 py-3">—</td>
                  <td className="px-4 py-3 text-right text-muted-foreground text-xs">Not configured</td>
                </tr>
              </tbody>
            </table>
          </div>
        </Section>
      )}

      {activeTab === "preferences" && (
        <Section title="Search Preferences" description="Default preferences for new searches.">
          <div className="space-y-4">
            <div className="space-y-2">
              <Label>Default Location</Label>
              <Input placeholder="e.g. Remote, Berlin, New York" />
            </div>
            <div className="space-y-2">
              <Label>Remote Preference</Label>
              <Select>
                <SelectTrigger>
                  <SelectValue>Any</SelectValue>
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="any">Any</SelectItem>
                  <SelectItem value="remote">Remote</SelectItem>
                  <SelectItem value="hybrid">Hybrid</SelectItem>
                  <SelectItem value="on_site">On-site</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label>Employment Types</Label>
              <div className="flex gap-2">
                <Button variant="outline" size="sm">Full-time</Button>
                <Button variant="outline" size="sm">Part-time</Button>
                <Button variant="outline" size="sm">Contract</Button>
              </div>
            </div>
          </div>
        </Section>
      )}
    </div>
  );
}
