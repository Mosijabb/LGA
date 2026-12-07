"use client";

// ---------------------------------------------------------------------------
// Job sources: status, configuration, live tests and enable/disable
// ---------------------------------------------------------------------------
// A provider is only described as "Functional" after a live test of a saved
// connection succeeds. Providers without a connector are shown as not
// implemented, so placeholders can never look like working sources.
import { useState } from "react";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { toast } from "@/lib/feedback/toast";
import { Trash2 } from "lucide-react";
import { readError, type ConnectionView, type ProviderView } from "./settings-types";

interface SettingsSourcesSectionProps {
  initialConnections: ConnectionView[];
  providers: ProviderView[];
}

export function SettingsSourcesSection({ initialConnections, providers }: SettingsSourcesSectionProps) {
  const [connections, setConnections] = useState<ConnectionView[]>(initialConnections);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [draftProvider, setDraftProvider] = useState<string>(providers.find((p) => p.implemented)?.providerType ?? "");
  const [draftName, setDraftName] = useState("");
  const [draftConfig, setDraftConfig] = useState("");
  const [draftSecret, setDraftSecret] = useState("");
  const [settingUp, setSettingUp] = useState(false);

  /** Quick-setup: enable the keyless default sources and verify each connection. */
  async function setupDefaults() {
    setSettingUp(true);
    try {
      const res = await fetch("/api/settings/quick-setup", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ testConnections: true }),
      });
      if (!res.ok) throw new Error(await readError(res, "Failed to set up default job sources."));
      const body = await res.json();
      const tested: Array<{ providerType: string; ok: boolean; message?: string }> = body.data?.tested ?? [];
      const failures = tested.filter((t) => !t.ok);
      if (tested.length > 0) {
        toast.success(
          failures.length === 0
            ? `Verified ${tested.length} default job source(s).`
            : `Set up ${tested.length - failures.length}/${tested.length} default source(s); ${failures.length} need attention.`
        );
        for (const failure of failures) {
          toast.error(`${failure.providerType}: ${failure.message ?? "test failed"}`);
        }
      } else {
        toast.success("Default job sources enabled.");
      }
      // Reload provider list so badges/status reflect the newly enabled sources.
      window.location.reload();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Failed to set up default job sources.");
    } finally {
      setSettingUp(false);
    }
  }

  const providerDef = providers.find((p) => p.providerType === draftProvider) ?? null;

  async function toggleEnabled(connection: ConnectionView, enabled: boolean) {
    setBusyId(connection.id);
    setConnections((prev) => prev.map((c) => (c.id === connection.id ? { ...c, enabled } : c)));
    try {
      const res = await fetch("/api/settings/connections", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          providerType: connection.providerType,
          name: connection.name,
          endpoint: connection.endpoint,
          config: connection.config,
          enabled,
          requestLimit: connection.requestLimit,
        }),
      });
      if (!res.ok) throw new Error(await readError(res, "Failed to update the job source."));
    } catch (error) {
      setConnections((prev) => prev.map((c) => (c.id === connection.id ? { ...c, enabled: !enabled } : c)));
      toast.error(error instanceof Error ? error.message : "Failed to update the job source.");
    } finally {
      setBusyId(null);
    }
  }

  async function testConnection(connection: ConnectionView) {
    setBusyId(connection.id);
    try {
      const res = await fetch("/api/settings/connections/test", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: connection.id }),
      });
      const body = await res.json().catch(() => null);
      const passed = res.ok && body?.data?.ok === true;
      const message: string = body?.data?.message ?? body?.error?.message ?? "The connection test failed.";
      setConnections((prev) =>
        prev.map((c) =>
          c.id === connection.id
            ? { ...c, lastSyncStatus: passed ? "OK" : "ERROR", lastError: passed ? null : message }
            : c
        )
      );
      if (passed) toast.success(`${connection.name}: ${message}`);
      else toast.error(`${connection.name}: ${message}`);
    } catch {
      toast.error("The connection test could not be run.");
    } finally {
      setBusyId(null);
    }
  }

  async function removeConnection(connection: ConnectionView) {
    if (!window.confirm(`Remove the job source "${connection.name}"?`)) return;
    setBusyId(connection.id);
    try {
      const res = await fetch("/api/settings/connections", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: connection.id }),
      });
      if (!res.ok) throw new Error(await readError(res, "Failed to remove the job source."));
      setConnections((prev) => prev.filter((c) => c.id !== connection.id));
      toast.success("Job source removed.");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Failed to remove the job source.");
    } finally {
      setBusyId(null);
    }
  }

  async function addSource() {
    if (!providerDef) return;
    const name = draftName.trim();
    if (!name) {
      toast.error("Give this job source a name.");
      return;
    }
    const config: Record<string, unknown> = {};
    let endpoint: string | undefined;
    if (providerDef.configField) {
      const field = providerDef.configField;
      const value = draftConfig.trim();
      if (!value && !field.optional) {
        toast.error(`${field.label} is required.`);
        return;
      }
      if (value && field.asEndpoint) {
        // Fetched as-is by the server: saved as the SSRF-checked endpoint.
        endpoint = /^https?:\/\//i.test(value) ? value : `https://${value}`;
      } else if (value) {
        config[field.key] = value;
      }
    }
    setSaving(true);
    try {
      const res = await fetch("/api/settings/connections", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          providerType: providerDef.providerType,
          name,
          endpoint,
          config,
          secret: draftSecret.trim() || undefined,
          enabled: true,
          requestLimit: 50,
        }),
      });
      if (!res.ok) throw new Error(await readError(res, "Failed to save the job source."));
      const body = await res.json();
      const saved = body.data.connection as ConnectionView & { secretHint?: string | null };
      setConnections((prev) => [
        ...prev.filter((c) => c.id !== saved.id),
        {
          id: saved.id,
          providerType: saved.providerType,
          name: saved.name,
          endpoint: saved.endpoint,
          config: (saved.config ?? {}) as Record<string, unknown>,
          enabled: saved.enabled,
          requestLimit: saved.requestLimit,
          hasSecret: providerDef.requiresCredential ? true : false,
          maskedHint: null,
          lastSyncStatus: saved.lastSyncStatus,
          lastError: saved.lastError,
          lastSyncAt: null,
        },
      ]);
      setDraftName("");
      setDraftConfig("");
      setDraftSecret("");
      toast.success("Job source saved. Test it to confirm it is reachable.");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Failed to save the job source.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-4">
      <Card className="overflow-hidden">
        <div className="flex flex-wrap items-start justify-between gap-3 border-b border-line-soft px-5 py-4">
          <div className="min-w-0">
            <h2 className="text-section-heading text-foreground">Your sources</h2>
            <p className="mt-0.5 text-[13px] text-muted-foreground">
              Discovery searches every enabled source. Test a source to confirm it is reachable.
            </p>
          </div>
          <Button variant="default" size="sm" onClick={setupDefaults} loading={settingUp} loadingText="Setting up…">
            Enable default sources
          </Button>
        </div>
        {connections.length === 0 ? (
          <p className="px-5 py-8 text-center text-[13px] text-muted-foreground">
            No job sources yet. Enable the default sources or add one below.
          </p>
        ) : (
          <ul className="divide-y divide-line-soft" role="list">
            {connections.map((c) => {
              const busy = busyId === c.id;
              const def = providers.find((p) => p.providerType === c.providerType);
              const configEntries = Object.entries(c.config ?? {});
              return (
                <li key={c.id} className="flex flex-wrap items-center gap-x-4 gap-y-2 px-5 py-3.5">
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="font-[580] text-foreground">{c.name}</h3>
                      {c.lastSyncStatus === "OK" ? <Badge variant="success">Reachable</Badge> : null}
                      {c.lastSyncStatus === "ERROR" ? <Badge variant="danger">Failed</Badge> : null}
                      {!c.lastSyncStatus ? <Badge variant="neutral">Not tested</Badge> : null}
                    </div>
                    <p className="truncate text-[12.5px] text-muted-foreground">
                      {def?.label ?? c.providerType}
                      {configEntries.length > 0 ? ` · ${configEntries.map(([k, v]) => `${k}: ${String(v)}`).join(", ")}` : ""}
                      {c.hasSecret ? " · credential stored (encrypted)" : ""}
                    </p>
                    {c.lastError ? <p className="text-[12.5px] text-destructive">{c.lastError}</p> : null}
                  </div>
                  <div className="flex items-center gap-1.5">
                    <Button variant="default" size="sm" loading={busy} onClick={() => testConnection(c)}>
                      Test
                    </Button>
                    <Button
                      variant="ghost"
                      size="sm"
                      disabled={busy}
                      onClick={() => removeConnection(c)}
                      aria-label={`Remove ${c.name}`}
                      className="text-destructive hover:text-destructive"
                    >
                      <Trash2 className="size-4" aria-hidden />
                    </Button>
                    <span className="mx-1 h-5 w-px bg-border" aria-hidden />
                    <Switch
                      checked={c.enabled}
                      disabled={busy}
                      aria-label={`Enable ${c.name}`}
                      onCheckedChange={(checked) => toggleEnabled(c, checked)}
                    />
                    <span className="w-14 text-[12.5px] text-muted-foreground">{c.enabled ? "Enabled" : "Off"}</span>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </Card>

      <Card className="overflow-hidden">
        <div className="border-b border-line-soft px-5 py-4">
          <h2 className="text-section-heading text-foreground">Add a job source</h2>
          <p className="mt-0.5 text-[13px] text-muted-foreground">Connect a company job board, a public job service or a feed.</p>
        </div>
        <div className="space-y-4 px-5 py-4">
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-2">
              <Label htmlFor="source-provider">Provider</Label>
              <select
                id="source-provider"
                value={draftProvider}
                onChange={(e) => setDraftProvider(e.target.value)}
                className="sel block w-full"
              >
                {!providerDef ? <option value={draftProvider}>Choose a provider</option> : null}
                {providers
                  .filter((p) => p.implemented)
                  .map((p) => (
                    <option key={p.providerType} value={p.providerType}>
                      {p.label}
                    </option>
                  ))}
              </select>
              {providerDef ? <p className="text-[12.5px] text-muted-foreground">{providerDef.description}</p> : null}
            </div>
            <div className="space-y-2">
              <Label htmlFor="source-name">Name</Label>
              <Input
                id="source-name"
                value={draftName}
                onChange={(e) => setDraftName(e.target.value)}
                placeholder="e.g. Sylvan Bond careers"
              />
            </div>
            {providerDef?.configField && (
              <div className="space-y-2">
                <Label htmlFor="source-config">{providerDef.configField.label}</Label>
                <Input
                  id="source-config"
                  value={draftConfig}
                  onChange={(e) => setDraftConfig(e.target.value)}
                  placeholder={providerDef.configField.placeholder}
                />
              </div>
            )}
            {providerDef?.requiresCredential && (
              <div className="space-y-2">
                <Label htmlFor="source-secret">{providerDef.credentialLabel ?? "API key"}</Label>
                <Input
                  id="source-secret"
                  type="password"
                  autoComplete="off"
                  value={draftSecret}
                  onChange={(e) => setDraftSecret(e.target.value)}
                  placeholder="Stored encrypted; never shown again"
                />
              </div>
            )}
          </div>
          <Button onClick={addSource} loading={saving} loadingText="Saving…" disabled={!providerDef}>
            Save job source
          </Button>
        </div>
      </Card>

      <Card className="overflow-hidden">
        <div className="border-b border-line-soft px-5 py-4">
          <h2 className="text-section-heading text-foreground">Available providers</h2>
          <p className="mt-0.5 text-[13px] text-muted-foreground">
            Keyless providers are ready to add. Those marked “Needs credential” need an API key from the provider.
          </p>
        </div>
        <ul className="grid gap-2 p-4 sm:grid-cols-2" role="list">
          {providers.map((p) => {
            const configured = connections.filter((c) => c.providerType === p.providerType);
            const functional = configured.some((c) => c.enabled && c.lastSyncStatus === "OK");
            const status = !p.implemented
              ? { label: "Not implemented", variant: "neutral" as const }
              : functional
                ? { label: "Working", variant: "success" as const }
                : configured.length > 0
                  ? { label: "Added, not tested", variant: "warning" as const }
                  : p.requiresCredential
                    ? { label: "Needs credential", variant: "outline" as const }
                    : { label: "Available", variant: "outline" as const };
            return (
              <li key={p.providerType}>
                <div className="h-full rounded-md border border-line-soft bg-background px-3.5 py-3">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <h3 className="font-[580] text-foreground">{p.label}</h3>
                      <p className="text-[12.5px] text-muted-foreground">{p.description}</p>
                    </div>
                    <Badge variant={status.variant}>{status.label}</Badge>
                  </div>
                </div>
              </li>
            );
          })}
        </ul>
      </Card>
    </div>
  );
}
