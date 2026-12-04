"use client";

// ---------------------------------------------------------------------------
// Settings: fit threshold, search preferences and job sources
// ---------------------------------------------------------------------------
// Every control persists through the server. Job sources show whether each
// provider is implemented and whether a saved connection is configured and
// reachable, so a placeholder is never presented as a working source.
import { useState } from "react";
import { Header } from "@/components/layout/header";
import { Section } from "@/components/layout/section";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { toast } from "@/lib/feedback/toast";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Database, Target, SlidersHorizontal } from "lucide-react";
import { SettingsSourcesSection } from "./settings-sources-section";
import {
  type ConnectionView,
  type ProviderView,
  type RemotePreference,
  type WorkspaceSettingsView,
  defaultSettings,
  readError,
  splitList,
} from "./settings-types";

export type { ConnectionView, ProviderView, WorkspaceSettingsView };

interface SettingsClientProps {
  initialSettings: WorkspaceSettingsView | null;
  initialConnections: ConnectionView[];
  providers: ProviderView[];
}

const TABS = [
  { id: "fit", label: "Fit threshold", icon: Target },
  { id: "sources", label: "Job sources", icon: Database },
  { id: "preferences", label: "Search preferences", icon: SlidersHorizontal },
] as const;

type TabId = (typeof TABS)[number]["id"];

const REMOTE_OPTIONS: Array<{ value: RemotePreference; label: string }> = [
  { value: "ANY", label: "Any" },
  { value: "REMOTE", label: "Remote" },
  { value: "HYBRID", label: "Hybrid" },
  { value: "ON_SITE", label: "On-site" },
];

const EMPLOYMENT_OPTIONS: Array<{ value: string; label: string }> = [
  { value: "FULL_TIME", label: "Full-time" },
  { value: "PART_TIME", label: "Part-time" },
  { value: "CONTRACT", label: "Contract" },
  { value: "INTERNSHIP", label: "Internship" },
  { value: "TEMPORARY", label: "Temporary" },
];

export function SettingsClient({ initialSettings, initialConnections, providers }: SettingsClientProps) {
  const [activeTab, setActiveTab] = useState<TabId>("fit");
  const [settings, setSettings] = useState<WorkspaceSettingsView | null>(initialSettings);
  const [saving, setSaving] = useState(false);

  const [minFitScore, setMinFitScore] = useState<number>(initialSettings?.minFitScore ?? 60);

  const [keywords, setKeywords] = useState((initialSettings?.keywords ?? []).join(", "));
  const [locations, setLocations] = useState((initialSettings?.locations ?? []).join(", "));
  const [remotePreference, setRemotePreference] = useState<RemotePreference>(
    initialSettings?.remotePreference ?? "ANY"
  );
  const [employmentTypes, setEmploymentTypes] = useState<string[]>(initialSettings?.employmentTypes ?? []);

  async function patchSettings(body: Record<string, unknown>, successMessage: string) {
    setSaving(true);
    try {
      const res = await fetch("/api/settings/workspace", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      if (!res.ok) throw new Error(await readError(res, "Failed to save settings."));
      const data = await res.json();
      setSettings((prev) => ({ ...(prev ?? defaultSettings()), ...data.data.settings }));
      toast.success(successMessage);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Failed to save settings.");
    } finally {
      setSaving(false);
    }
  }

  function saveFitThreshold() {
    if (!Number.isInteger(minFitScore) || minFitScore < 0 || minFitScore > 100) {
      toast.error("The fit threshold must be a whole number from 0 to 100.");
      return;
    }
    return patchSettings({ minFitScore }, `Minimum fit score saved (${minFitScore}).`);
  }

  function savePreferences() {
    return patchSettings(
      {
        keywords: splitList(keywords),
        locations: splitList(locations),
        remotePreference,
        employmentTypes,
      },
      "Search preferences saved."
    );
  }

  return (
    <div className="space-y-6">
      <Header title="Settings" description="Set your fit threshold, search preferences and job sources." />

      <div role="tablist" aria-label="Settings sections" className="flex flex-wrap gap-1">
        {TABS.map((tab) => {
          const Icon = tab.icon;
          const selected = activeTab === tab.id;
          return (
            <Button
              key={tab.id}
              role="tab"
              aria-selected={selected}
              onClick={() => setActiveTab(tab.id)}
              variant={selected ? "primary" : "outline"}
              size="sm"
            >
              <Icon className="size-4 mr-2" aria-hidden />
              {tab.label}
            </Button>
          );
        })}
      </div>

      {activeTab === "fit" && (
        <Section
          title="Minimum fit score"
          description="Discovered jobs scoring at or above this value are prepared automatically: a tailored CV and cover letter, with the application set to Ready to Apply."
        >
          <div className="flex flex-wrap items-end gap-4">
            <div className="space-y-2">
              <Label htmlFor="min-fit-score">Threshold (0–100)</Label>
              <Input
                id="min-fit-score"
                type="number"
                min={0}
                max={100}
                step={1}
                value={minFitScore}
                onChange={(e) => setMinFitScore(Number(e.target.value))}
                className="w-32"
              />
            </div>
            <Button onClick={saveFitThreshold} loading={saving} loadingText="Saving…">
              Save threshold
            </Button>
          </div>
          <p className="text-sm text-muted-foreground">
            Saved value: {settings?.minFitScore ?? "—"}. Lower it to prepare more applications; raise it to be more selective.
          </p>
        </Section>
      )}

      {activeTab === "sources" && (
        <SettingsSourcesSection initialConnections={initialConnections} providers={providers} />
      )}

      {activeTab === "preferences" && (
        <Section title="Search preferences" description="Applied to every discovery run. Separate multiple values with commas.">
          <div className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="pref-keywords">Keywords</Label>
              <Input
                id="pref-keywords"
                value={keywords}
                onChange={(e) => setKeywords(e.target.value)}
                placeholder="e.g. data engineer, python"
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="pref-locations">Locations</Label>
              <Input
                id="pref-locations"
                value={locations}
                onChange={(e) => setLocations(e.target.value)}
                placeholder="e.g. Remote, Berlin"
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="pref-remote">Remote preference</Label>
              <Select value={remotePreference} onValueChange={(v) => setRemotePreference(v as RemotePreference)}>
                <SelectTrigger id="pref-remote" className="w-48">
                  <SelectValue>{REMOTE_OPTIONS.find((o) => o.value === remotePreference)?.label}</SelectValue>
                </SelectTrigger>
                <SelectContent>
                  {REMOTE_OPTIONS.map((o) => (
                    <SelectItem key={o.value} value={o.value}>
                      {o.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <fieldset className="space-y-2">
              <legend className="text-sm font-medium text-foreground">Employment types</legend>
              <div className="flex flex-wrap gap-2">
                {EMPLOYMENT_OPTIONS.map((o) => {
                  const selected = employmentTypes.includes(o.value);
                  return (
                    <Button
                      key={o.value}
                      type="button"
                      variant={selected ? "primary" : "outline"}
                      size="sm"
                      aria-pressed={selected}
                      onClick={() =>
                        setEmploymentTypes((prev) =>
                          prev.includes(o.value) ? prev.filter((v) => v !== o.value) : [...prev, o.value]
                        )
                      }
                    >
                      {o.label}
                    </Button>
                  );
                })}
              </div>
            </fieldset>
            <Button onClick={savePreferences} loading={saving} loadingText="Saving…">
              Save preferences
            </Button>
          </div>
        </Section>
      )}
    </div>
  );
}
