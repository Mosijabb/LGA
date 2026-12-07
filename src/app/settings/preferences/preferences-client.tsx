"use client";

import { useState } from "react";
import { Check, Target, MapPin, Briefcase, Globe, Shield, Save, DollarSign } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardHeader, CardTitle, CardBody } from "@/components/ui/card";
import { toast } from "@/lib/feedback/toast";
import { Header } from "@/components/layout/header";

interface PreferencesClientProps {
  initialSettings: {
    minFitScore: number;
    keywords: string[];
    locations: string[];
    remotePreference: "REMOTE" | "HYBRID" | "ON_SITE" | "ANY";
    employmentTypes: string[];
    excludedCompanies: string[];
    excludedKeywords: string[];
    salaryMin: number | null;
    salaryMax: number | null;
    currency: string | null;
  } | null;
}

const REMOTE_OPTIONS = [
  { value: "ANY", label: "Any" },
  { value: "REMOTE", label: "Remote" },
  { value: "HYBRID", label: "Hybrid" },
  { value: "ON_SITE", label: "On-site" },
] as const;

const EMPLOYMENT_OPTIONS = [
  { value: "FULL_TIME", label: "Full-time" },
  { value: "PART_TIME", label: "Part-time" },
  { value: "CONTRACT", label: "Contract" },
  { value: "INTERNSHIP", label: "Internship" },
  { value: "TEMPORARY", label: "Temporary" },
] as const;

const EXCLUDED_COMPANIES_OPTIONS = [
  { value: "google", label: "Google" },
  { value: "meta", label: "Meta" },
  { value: "amazon", label: "Amazon" },
  { value: "microsoft", label: "Microsoft" },
  { value: "apple", label: "Apple" },
] as const;

const EXCLUDED_KEYWORDS_OPTIONS = [
  { value: "senior", label: "Senior" },
  { value: "lead", label: "Lead" },
  { value: "principal", label: "Principal" },
  { value: "architect", label: "Architect" },
  { value: "manager", label: "Manager" },
  { value: "director", label: "Director" },
  { value: "vp", label: "VP" },
  { value: "cto", label: "CTO" },
] as const;

/** Preset chips plus any saved custom values, so every saved exclusion is visible and removable. */
function withCustom(
  presets: ReadonlyArray<{ value: string; label: string }>,
  selected: string[]
): Array<{ value: string; label: string }> {
  const custom = selected
    .filter((v) => !presets.some((p) => p.value === v))
    .map((v) => ({ value: v, label: v }));
  return [...presets, ...custom];
}

export function PreferencesClient({ initialSettings }: PreferencesClientProps) {
  const [saving, setSaving] = useState(false);
  const [minFitScore, setMinFitScore] = useState(initialSettings?.minFitScore ?? 60);
  const [keywords, setKeywords] = useState((initialSettings?.keywords ?? []).join(", "));
  const [locations, setLocations] = useState((initialSettings?.locations ?? []).join(", "));
  const [remotePreference, setRemotePreference] = useState<"REMOTE" | "HYBRID" | "ON_SITE" | "ANY">(
    initialSettings?.remotePreference ?? "ANY"
  );
  const [employmentTypes, setEmploymentTypes] = useState<string[]>(initialSettings?.employmentTypes ?? []);
  const [excludedCompanies, setExcludedCompanies] = useState<string[]>(initialSettings?.excludedCompanies ?? []);
  const [excludedKeywords, setExcludedKeywords] = useState<string[]>(initialSettings?.excludedKeywords ?? []);
  // Empty input = no bound (saved as null), so an unset salary is never saved as 0.
  const [salaryMin, setSalaryMin] = useState(initialSettings?.salaryMin != null ? String(initialSettings.salaryMin) : "");
  const [salaryMax, setSalaryMax] = useState(initialSettings?.salaryMax != null ? String(initialSettings.salaryMax) : "");
  const [currency, setCurrency] = useState(initialSettings?.currency ?? "");

  const splitList = (value: string): string[] => {
    return value
      .split(",")
      .map((v) => v.trim())
      .filter((v, i, arr) => v.length > 0 && arr.indexOf(v) === i);
  };

  async function savePreferences() {
    setSaving(true);
    try {
      const res = await fetch("/api/settings/workspace", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          minFitScore,
          keywords: splitList(keywords),
          locations: splitList(locations),
          remotePreference,
          employmentTypes,
          excludedCompanies,
          excludedKeywords,
          salaryMin: salaryMin === "" ? null : Number(salaryMin),
          salaryMax: salaryMax === "" ? null : Number(salaryMax),
          currency: currency.trim() === "" ? null : currency.trim().toUpperCase(),
        }),
      });
      if (!res.ok) throw new Error("Failed to save preferences");
      toast.success("Preferences saved");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Failed to save preferences");
    } finally {
      setSaving(false);
    }
  }

  function saveFitScore() {
    if (!Number.isInteger(minFitScore) || minFitScore < 0 || minFitScore > 100) {
      toast.error("The fit threshold must be a whole number from 0 to 100.");
      return;
    }
    return fetch("/api/settings/workspace", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ minFitScore }),
    }).then(res => {
      if (!res.ok) throw new Error("Failed to save");
      toast.success(`Minimum fit score saved (${minFitScore}).`);
    }).catch(() => toast.error("Failed to save threshold"));
  }

  return (
    <div className="max-w-[1100px] space-y-3">
      <Header
        title="Job Preferences"
        description="Set your search preferences. Applied to every discovery run. Separate multiple values with commas."
      />

      {/* Fit Score Card */}
      <Card>
        <CardHeader>
          <div className="flex w-full flex-wrap items-center gap-x-2 gap-y-1">
            <CardTitle>Minimum Fit Score</CardTitle>
            <div className="ml-auto flex items-center gap-1.5 text-[12.5px] text-muted-foreground">
              <Target className="size-3.5" aria-hidden />
              <span>Jobs scoring at or above this threshold are prepared automatically</span>
            </div>
              </div>
          </CardHeader>
          <CardBody>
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
                  onChange={(e) => setMinFitScore(Math.max(0, Math.min(100, Number(e.target.value) || 0)))}
                  className="w-32"
                />
              </div>
              <Button onClick={saveFitScore} loading={false}>
                <Save className="size-4" aria-hidden /> Save threshold
              </Button>
            </div>
            <p className="mt-3 text-[13px] text-muted-foreground">
              Current: {minFitScore}. Lower it to prepare more applications; raise it to be more selective.
            </p>
          </CardBody>
        </Card>

        {/* Keywords & Locations */}
        <div className="grid gap-3 md:grid-cols-2">
          <Card>
            <CardHeader>
              <div className="flex w-full flex-wrap items-center gap-x-2 gap-y-1">
                <CardTitle>Keywords</CardTitle>
                <div className="ml-auto flex items-center gap-1.5 text-[12.5px] text-muted-foreground">
                  <Target className="size-3.5" aria-hidden />
                  <span>Comma-separated. Used to filter job titles and descriptions.</span>
                </div>
              </div>
              </CardHeader>
              <CardBody>
                <div className="space-y-2">
                  <Label htmlFor="pref-keywords">Keywords</Label>
                  <Input
                    id="pref-keywords"
                    placeholder="e.g. data engineer, python, machine learning"
                    value={keywords}
                    onChange={(e) => setKeywords(e.target.value)}
                  />
                </div>
              </CardBody>
            </Card>

          <Card>
            <CardHeader>
              <div className="flex w-full flex-wrap items-center gap-x-2 gap-y-1">
                <CardTitle>Locations</CardTitle>
                <div className="ml-auto flex items-center gap-1.5 text-[12.5px] text-muted-foreground">
                  <MapPin className="size-3.5" aria-hidden />
                  <span>Comma-separated. e.g. Remote, Berlin, London</span>
                </div>
              </div>
              </CardHeader>
              <CardBody>
                <div className="space-y-2">
                  <Label htmlFor="pref-locations">Locations</Label>
                  <Input
                    id="pref-locations"
                    placeholder="e.g. Remote, Berlin, London"
                    value={locations}
                    onChange={(e) => setLocations(e.target.value)}
                  />
                </div>
              </CardBody>
            </Card>
        </div>

        {/* Remote & Employment Type */}
        <div className="grid gap-3 md:grid-cols-2">
          <Card>
            <CardHeader>
              <div className="flex w-full flex-wrap items-center gap-x-2 gap-y-1">
                <CardTitle>Remote Preference</CardTitle>
                <div className="ml-auto flex items-center gap-1.5 text-[12.5px] text-muted-foreground">
                  <Globe className="size-3.5" aria-hidden />
                  <span>Preferred work arrangement</span>
                </div>
              </div>
              </CardHeader>
              <CardBody>
                <label htmlFor="pref-remote" className="sr-only">Remote preference</label>
                <select
                  id="pref-remote"
                  value={remotePreference}
                  onChange={(e) => setRemotePreference(e.target.value as "REMOTE" | "HYBRID" | "ON_SITE" | "ANY")}
                  className="sel block w-full"
                >
                  {REMOTE_OPTIONS.map((o) => (
                    <option key={o.value} value={o.value}>{o.label}</option>
                  ))}
                </select>
              </CardBody>
            </Card>

          <Card>
            <CardHeader>
              <div className="flex w-full flex-wrap items-center gap-x-2 gap-y-1">
                <CardTitle>Employment Types</CardTitle>
                <div className="ml-auto flex items-center gap-1.5 text-[12.5px] text-muted-foreground">
                  <Briefcase className="size-3.5" aria-hidden />
                  <span>Select all that apply</span>
                </div>
              </div>
              </CardHeader>
              <CardBody>
                <fieldset className="space-y-2">
                  <legend className="sr-only">Employment types</legend>
                  <div className="flex flex-wrap gap-1.5">
                    {EMPLOYMENT_OPTIONS.map((o) => {
                      const selected = employmentTypes.includes(o.value);
                      return (
                        <button
                          key={o.value}
                          type="button"
                          className="chk"
                          aria-pressed={selected}
                          onClick={() =>
                            setEmploymentTypes((prev) =>
                              prev.includes(o.value)
                                ? prev.filter((v) => v !== o.value)
                                : [...prev, o.value]
                            )
                          }
                        >
                          <Check className="size-3.5" aria-hidden />
                          {o.label}
                        </button>
                      );
                    })}
                  </div>
                </fieldset>
              </CardBody>
            </Card>
        </div>

        {/* Salary & Exclusions */}
        <div className="grid gap-3 md:grid-cols-2">
          <Card>
            <CardHeader>
              <div className="flex w-full flex-wrap items-center gap-x-2 gap-y-1">
                <CardTitle>Salary Expectations</CardTitle>
                <div className="ml-auto flex items-center gap-1.5 text-[12.5px] text-muted-foreground">
                  <DollarSign className="size-3.5" aria-hidden />
                  <span>Optional. Saved for your reference; discovery does not filter on it yet.</span>
                </div>
              </div>
              </CardHeader>
              <CardBody className="space-y-4">
                <div className="grid gap-4 md:grid-cols-2">
                  <div className="space-y-2">
                    <Label htmlFor="salary-min">Minimum Salary</Label>
                    <Input
                      id="salary-min"
                      type="number"
                      min={0}
                      step={1000}
                      value={salaryMin}
                      onChange={(e) => setSalaryMin(e.target.value)}
                      placeholder="Not set"
                      />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="salary-max">Maximum Salary</Label>
                    <Input
                      id="salary-max"
                      type="number"
                      min={0}
                      step={1000}
                      value={salaryMax}
                      onChange={(e) => setSalaryMax(e.target.value)}
                      placeholder="No limit"
                      />
                  </div>
                </div>
                <div className="space-y-2">
                  <Label htmlFor="currency">Currency</Label>
                  <Input
                    id="currency"
                    type="text"
                    value={currency}
                    onChange={(e) => setCurrency(e.target.value.toUpperCase())}
                    className="w-32"
                    maxLength={3}
                    placeholder="e.g. SEK"
                  />
                </div>
              </CardBody>
            </Card>

          <Card>
            <CardHeader>
              <div className="flex w-full flex-wrap items-center gap-x-2 gap-y-1">
                <CardTitle>Excluded Companies</CardTitle>
                <div className="ml-auto flex items-center gap-1.5 text-[12.5px] text-muted-foreground">
                  <Shield className="size-3.5" aria-hidden />
                  <span>Saved with your preferences; not yet applied to discovery</span>
                </div>
              </div>
              </CardHeader>
              <CardBody>
                <div className="space-y-3">
                  <div className="flex flex-wrap gap-1.5">
                    {withCustom(EXCLUDED_COMPANIES_OPTIONS, excludedCompanies).map((o) => {
                      const selected = excludedCompanies.includes(o.value);
                      return (
                        <button
                          key={o.value}
                          type="button"
                          className="chk"
                          aria-pressed={selected}
                          onClick={() =>
                            setExcludedCompanies((prev) =>
                              prev.includes(o.value)
                                ? prev.filter((v) => v !== o.value)
                                : [...prev, o.value]
                            )
                          }
                        >
                          <Check className="size-3.5" aria-hidden />
                          {o.label}
                        </button>
                      );
                    })}
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="custom-excluded-company">Add Custom</Label>
                    <Input
                      id="custom-excluded-company"
                      placeholder="e.g. Company Name"
                      onKeyDown={(e) => {
                        if (e.key === "Enter") {
                          e.preventDefault();
                          const value = e.currentTarget.value.trim().toLowerCase();
                          if (value && !excludedCompanies.includes(value)) {
                            setExcludedCompanies((prev) => [...prev, value]);
                            e.currentTarget.value = "";
                          }
                        }
                      }}
                      />
                  </div>
                </div>
              </CardBody>
            </Card>
        </div>

        {/* Excluded Keywords */}
        <div className="grid gap-3">
          <Card>
            <CardHeader>
              <div className="flex w-full flex-wrap items-center gap-x-2 gap-y-1">
                <CardTitle>Excluded Keywords</CardTitle>
                <div className="ml-auto flex items-center gap-1.5 text-[12.5px] text-muted-foreground">
                  <Shield className="size-3.5" aria-hidden />
                  <span>Saved with your preferences; not yet applied to discovery</span>
                </div>
              </div>
              </CardHeader>
              <CardBody>
                <div className="space-y-3">
                  <div className="flex flex-wrap gap-1.5">
                    {withCustom(EXCLUDED_KEYWORDS_OPTIONS, excludedKeywords).map((o) => {
                      const selected = excludedKeywords.includes(o.value);
                      return (
                        <button
                          key={o.value}
                          type="button"
                          className="chk"
                          aria-pressed={selected}
                          onClick={() =>
                            setExcludedKeywords((prev) =>
                              prev.includes(o.value)
                                ? prev.filter((v) => v !== o.value)
                                : [...prev, o.value]
                            )
                          }
                        >
                          <Check className="size-3.5" aria-hidden />
                          {o.label}
                        </button>
                      );
                    })}
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="custom-excluded-keyword">Add Custom</Label>
                    <Input
                      id="custom-excluded-keyword"
                      placeholder="e.g. manager, director"
                      onKeyDown={(e) => {
                        if (e.key === "Enter") {
                          e.preventDefault();
                          const value = e.currentTarget.value.trim().toLowerCase();
                          if (value && !excludedKeywords.includes(value)) {
                            setExcludedKeywords((prev) => [...prev, value]);
                            e.currentTarget.value = "";
                          }
                        }
                      }}
                      />
                  </div>
                </div>
              </CardBody>
            </Card>
        </div>

        {/* Save Button */}
        <div className="sticky bottom-0 -mx-1 flex justify-end border-t border-border bg-background/90 px-1 py-3 backdrop-blur">
          <Button onClick={savePreferences} loading={saving} loadingText="Saving…" className="w-full sm:w-auto">
            <Save className="size-4" aria-hidden /> Save all preferences
          </Button>
        </div>
      </div>
  );
}

