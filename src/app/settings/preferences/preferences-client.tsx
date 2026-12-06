"use client";

import { useState } from "react";
import { Target, MapPin, Briefcase, Globe, Shield, Save, RefreshCw, DollarSign, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardHeader, CardTitle, CardDescription, CardBody, CardFooter } from "@/components/ui/card";
import { Separator } from "@/components/ui/separator";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { toast } from "@/lib/feedback/toast";
import { cn } from "@/lib/utils";
import { Header } from "@/components/layout/header";

interface PreferencesClientProps {
  initialSettings: {
    minFitScore: number;
    keywords: string[];
    locations: string[];
    remotePreference: "REMOTE" | "HYBRID" | "ON_SITE" | "ANY";
    employmentTypes: string[];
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

export function PreferencesClient({ initialSettings }: PreferencesClientProps) {
  const [saving, setSaving] = useState(false);
  const [minFitScore, setMinFitScore] = useState(initialSettings?.minFitScore ?? 60);
  const [keywords, setKeywords] = useState((initialSettings?.keywords ?? []).join(", "));
  const [locations, setLocations] = useState((initialSettings?.locations ?? []).join(", "));
  const [remotePreference, setRemotePreference] = useState<"REMOTE" | "HYBRID" | "ON_SITE" | "ANY">(
    initialSettings?.remotePreference ?? "ANY"
  );
  const [employmentTypes, setEmploymentTypes] = useState<string[]>(initialSettings?.employmentTypes ?? []);
  const [excludedCompanies, setExcludedCompanies] = useState<string[]>([]);
  const [excludedKeywords, setExcludedKeywords] = useState<string[]>([]);
  const [salaryMin, setSalaryMin] = useState(0);
  const [salaryMax, setSalaryMax] = useState(0);
  const [currency, setCurrency] = useState("USD");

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
          salaryMin,
          salaryMax,
          currency,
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
    <div className="space-y-6 max-w-[1100px]">
      <Header
        title="Job Preferences"
        description="Set your search preferences. Applied to every discovery run. Separate multiple values with commas."
      />

      {/* Fit Score Card */}
      <Card>
        <CardHeader>
          <div className="flex items-center gap-2">
            <CardTitle>Minimum Fit Score</CardTitle>
            <div className="flex items-center gap-1 text-xs text-muted-foreground">
              <Target className="size-3" />
              <span>Jobs scoring at or above this threshold are prepared automatically</span>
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
              <Button onClick={saveFitScore} loading={false} className="h-9">
                <Save className="size-4 mr-2" /> Save Threshold
              </Button>
            </div>
            <p className="text-sm text-muted-foreground mt-2">
              Current: {minFitScore}. Lower it to prepare more applications; raise it to be more selective.
            </p>
          </CardBody>
        </Card>

        {/* Keywords & Locations */}
        <div className="grid gap-6 md:grid-cols-2">
          <Card>
            <CardHeader>
              <div className="flex items-center gap-2">
                <CardTitle>Keywords</CardTitle>
                <div className="flex items-center gap-1 text-xs text-muted-foreground">
                  <Target className="size-3" />
                  <span>Comma-separated. Used to filter job titles and descriptions.</span>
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
                    className="h-9"
                  />
                </div>
              </CardBody>
            </Card>

          <Card>
            <CardHeader>
              <div className="flex items-center gap-2">
                <CardTitle>Locations</CardTitle>
                <div className="flex items-center gap-1 text-xs text-muted-foreground">
                  <MapPin className="size-3" />
                  <span>Comma-separated. e.g. Remote, Berlin, London</span>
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
                    className="h-9"
                  />
                </div>
              </CardBody>
            </Card>
        </div>

        {/* Remote & Employment Type */}
        <div className="grid gap-6 md:grid-cols-2">
          <Card>
            <CardHeader>
              <div className="flex items-center gap-2">
                <CardTitle>Remote Preference</CardTitle>
                <div className="flex items-center gap-1 text-xs text-muted-foreground">
                  <Globe className="size-3" />
                  <span>Preferred work arrangement</span>
                </div>
              </CardHeader>
              <CardBody>
                <Select value={remotePreference} onValueChange={setRemotePreference}>
                  <SelectTrigger className="h-9 w-full">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {REMOTE_OPTIONS.map((o) => (
                      <SelectItem key={o.value} value={o.value}>{o.label}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </CardBody>
            </Card>

          <Card>
            <CardHeader>
              <div className="flex items-center gap-2">
                <CardTitle>Employment Types</CardTitle>
                <div className="flex items-center gap-1 text-xs text-muted-foreground">
                  <Briefcase className="size-3" />
                  <span>Select all that apply</span>
                </div>
              </CardHeader>
              <CardBody>
                <fieldset className="space-y-2">
                  <legend className="sr-only">Employment types</legend>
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
                              prev.includes(o.value)
                                ? prev.filter((v) => v !== o.value)
                                : [...prev, o.value]
                            )
                          }
                        >
                          {o.label}
                        </Button>
                      );
                    })}
                  </div>
                </fieldset>
              </CardBody>
            </Card>
        </div>

        {/* Salary & Exclusions */}
        <div className="grid gap-6 md:grid-cols-2">
          <Card>
            <CardHeader>
              <div className="flex items-center gap-2">
                <CardTitle>Salary Expectations</CardTitle>
                <div className="flex items-center gap-1 text-xs text-muted-foreground">
                  <DollarSign className="size-3" />
                  <span>Optional. Used to filter jobs by salary range.</span>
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
                      onChange={(e) => setSalaryMin(Number(e.target.value) || 0)}
                      placeholder="0"
                      className="h-9"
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
                      onChange={(e) => setSalaryMax(Number(e.target.value) || 0)}
                      placeholder="No limit"
                      className="h-9"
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
                    className="h-9 w-32"
                    maxLength={3}
                  />
                </div>
              </CardBody>
            </Card>

          <Card>
            <CardHeader>
              <div className="flex items-center gap-2">
                <CardTitle>Excluded Companies</CardTitle>
                <div className="flex items-center gap-1 text-xs text-muted-foreground">
                  <Shield className="size-3" />
                  <span>Companies you never want to see in results</span>
                </div>
              </CardHeader>
              <CardBody>
                <div className="space-y-2">
                  <div className="flex flex-wrap gap-2">
                    {EXCLUDED_COMPANIES_OPTIONS.map((o) => {
                      const selected = excludedCompanies.includes(o.value);
                      return (
                        <Button
                          key={o.value}
                          type="button"
                          variant={selected ? "primary" : "outline"}
                          size="sm"
                          aria-pressed={selected}
                          onClick={() =>
                            setExcludedCompanies((prev) =>
                              prev.includes(o.value)
                                ? prev.filter((v) => v !== o.value)
                                : [...prev, o.value]
                            )
                          }
                        >
                          {o.label}
                        </Button>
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
                      className="h-9"
                    />
                  </div>
                </div>
              </CardBody>
            </Card>
        </div>

        {/* Excluded Keywords */}
        <div className="grid gap-6 md:grid-cols-1">
          <Card>
            <CardHeader>
              <div className="flex items-center gap-2">
                <CardTitle>Excluded Keywords</CardTitle>
                <div className="flex items-center gap-1 text-xs text-muted-foreground">
                  <Shield className="size-3" />
                  <span>Keywords that will exclude a job from results</span>
                </div>
              </CardHeader>
              <CardBody>
                <div className="space-y-2">
                  <div className="flex flex-wrap gap-2">
                    {EXCLUDED_KEYWORDS_OPTIONS.map((o) => {
                      const selected = excludedKeywords.includes(o.value);
                      return (
                        <Button
                          key={o.value}
                          type="button"
                          variant={selected ? "primary" : "outline"}
                          size="sm"
                          aria-pressed={selected}
                          onClick={() =>
                            setExcludedKeywords((prev) =>
                              prev.includes(o.value)
                                ? prev.filter((v) => v !== o.value)
                                : [...prev, o.value]
                            )
                          }
                        >
                          {o.label}
                        </Button>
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
                      className="h-9"
                    />
                  </div>
                </div>
              </CardBody>
            </Card>
        </div>

        {/* Save Button */}
        <div className="flex justify-end pt-4 border-t border-border">
          <Button onClick={savePreferences} loading={saving} loadingText="Saving…" className="w-full sm:w-auto">
            <Save className="size-4 mr-2" /> Save All Preferences
          </Button>
        </div>
      </div>
    </div>
  );
}

function formatDateTime(dateStr: string): string {
  return new Date(dateStr).toLocaleString();
}