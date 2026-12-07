"use client";

// ---------------------------------------------------------------------------
// Settings → Job preferences
// ---------------------------------------------------------------------------
// One form for everything discovery and matching read from WorkspaceSettings:
// the fit threshold for automatic preparation, the default search terms, the
// salary range and the exclusions. Saved with one PATCH /api/settings/workspace.
import { useMemo, useState } from "react";
import { Check, Plus, Save, X } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { toast } from "@/lib/feedback/toast";
import { cn } from "@/lib/utils";

import { readError, splitList, type RemotePreference } from "../settings-types";

interface PreferencesClientProps {
  initialSettings: {
    minFitScore: number;
    keywords: string[];
    locations: string[];
    remotePreference: RemotePreference;
    employmentTypes: string[];
    excludedCompanies: string[];
    excludedKeywords: string[];
    salaryMin: number | null;
    salaryMax: number | null;
    currency: string | null;
  } | null;
}

const REMOTE_OPTIONS: Array<{ value: RemotePreference; label: string }> = [
  { value: "ANY", label: "Any" },
  { value: "REMOTE", label: "Remote" },
  { value: "HYBRID", label: "Hybrid" },
  { value: "ON_SITE", label: "On-site" },
];

const EMPLOYMENT_OPTIONS = [
  { value: "FULL_TIME", label: "Full-time" },
  { value: "PART_TIME", label: "Part-time" },
  { value: "CONTRACT", label: "Contract" },
  { value: "INTERNSHIP", label: "Internship" },
  { value: "TEMPORARY", label: "Temporary" },
] as const;

/** One-click suggestions for title words people commonly exclude. */
const KEYWORD_SUGGESTIONS = ["senior", "lead", "principal", "manager", "director", "head", "intern"];

interface FormState {
  minFitScore: string;
  keywords: string;
  locations: string;
  remotePreference: RemotePreference;
  employmentTypes: string[];
  excludedCompanies: string[];
  excludedKeywords: string[];
  salaryMin: string;
  salaryMax: string;
  currency: string;
}

function toForm(s: PreferencesClientProps["initialSettings"]): FormState {
  return {
    minFitScore: String(s?.minFitScore ?? 60),
    keywords: (s?.keywords ?? []).join(", "),
    locations: (s?.locations ?? []).join(", "),
    remotePreference: s?.remotePreference ?? "ANY",
    employmentTypes: s?.employmentTypes ?? [],
    excludedCompanies: s?.excludedCompanies ?? [],
    excludedKeywords: s?.excludedKeywords ?? [],
    // Empty input = no bound (saved as null), so an unset salary is never saved as 0.
    salaryMin: s?.salaryMin != null ? String(s.salaryMin) : "",
    salaryMax: s?.salaryMax != null ? String(s.salaryMax) : "",
    currency: s?.currency ?? "",
  };
}

/** Validate the form and build the PATCH body, or return a message to show. */
function toPayload(form: FormState): { ok: true; body: Record<string, unknown> } | { ok: false; message: string } {
  const fit = Number(form.minFitScore);
  if (form.minFitScore.trim() === "" || !Number.isInteger(fit) || fit < 0 || fit > 100) {
    return { ok: false, message: "The minimum fit score must be a whole number from 0 to 100." };
  }
  const parseSalary = (raw: string, label: string): number | null | string => {
    const t = raw.trim();
    if (t === "") return null;
    const n = Number(t);
    return Number.isInteger(n) && n >= 0 ? n : `${label} must be a whole number of 0 or more.`;
  };
  const min = parseSalary(form.salaryMin, "Minimum salary");
  if (typeof min === "string") return { ok: false, message: min };
  const max = parseSalary(form.salaryMax, "Maximum salary");
  if (typeof max === "string") return { ok: false, message: max };
  if (min !== null && max !== null && min > max) {
    return { ok: false, message: "The minimum salary is higher than the maximum." };
  }
  const currency = form.currency.trim().toUpperCase();
  if (currency !== "" && !/^[A-Z]{3}$/.test(currency)) {
    return { ok: false, message: "Use a three-letter currency code, for example SEK or EUR." };
  }
  return {
    ok: true,
    body: {
      minFitScore: fit,
      keywords: splitList(form.keywords),
      locations: splitList(form.locations),
      remotePreference: form.remotePreference,
      employmentTypes: form.employmentTypes,
      excludedCompanies: form.excludedCompanies,
      excludedKeywords: form.excludedKeywords,
      salaryMin: min,
      salaryMax: max,
      currency: currency === "" ? null : currency,
    },
  };
}

export function PreferencesClient({ initialSettings }: PreferencesClientProps) {
  const [form, setForm] = useState<FormState>(() => toForm(initialSettings));
  const [saved, setSaved] = useState<FormState>(() => toForm(initialSettings));
  const [saving, setSaving] = useState(false);
  const dirty = useMemo(() => JSON.stringify(form) !== JSON.stringify(saved), [form, saved]);

  const set = <K extends keyof FormState>(key: K, value: FormState[K]) => setForm((prev) => ({ ...prev, [key]: value }));
  const toggle = (key: "employmentTypes" | "excludedKeywords", value: string) =>
    setForm((prev) => ({
      ...prev,
      [key]: prev[key].includes(value) ? prev[key].filter((v) => v !== value) : [...prev[key], value],
    }));

  async function save() {
    const payload = toPayload(form);
    if (!payload.ok) {
      toast.error(payload.message);
      return;
    }
    setSaving(true);
    try {
      const res = await fetch("/api/settings/workspace", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload.body),
      });
      if (!res.ok) throw new Error(await readError(res, "Could not save your preferences."));
      // Show what was stored (trimmed lists, upper-case currency).
      const normalised: FormState = {
        ...form,
        minFitScore: String(payload.body.minFitScore),
        keywords: (payload.body.keywords as string[]).join(", "),
        locations: (payload.body.locations as string[]).join(", "),
        currency: (payload.body.currency as string | null) ?? "",
      };
      setForm(normalised);
      setSaved(normalised);
      toast.success("Job preferences saved");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not save your preferences.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <form
      className="space-y-4"
      onSubmit={(e) => {
        e.preventDefault();
        void save();
      }}
    >
      <SettingsCard title="Automatic preparation" description="What happens after discovery scores a job against your Master CV.">
        <Row
          label="Minimum fit score"
          htmlFor="min-fit-score"
          help="Jobs at or above this score get a tailored CV and cover letter and move to Ready to apply. Lower it to prepare more; raise it to be more selective."
        >
          <div className="flex items-center gap-4">
            <input
              type="range"
              min={0}
              max={100}
              step={5}
              value={Number(form.minFitScore) || 0}
              onChange={(e) => set("minFitScore", e.target.value)}
              aria-label="Minimum fit score slider"
              className="h-1.5 w-full max-w-[280px] cursor-pointer accent-[var(--primary)]"
            />
            <Input
              id="min-fit-score"
              type="number"
              inputMode="numeric"
              min={0}
              max={100}
              step={1}
              value={form.minFitScore}
              onChange={(e) => set("minFitScore", e.target.value)}
              className="w-20 tabular-nums"
            />
          </div>
        </Row>
      </SettingsCard>

      <SettingsCard
        title="Search"
        description="Defaults for Discover. You can change them for a single run on the Discover page."
      >
        <Row label="Keywords" htmlFor="pref-keywords" help="Comma-separated. Sent to job sources as search terms.">
          <Input
            id="pref-keywords"
            placeholder="e.g. adhesive, bio-based, wood bonding"
            value={form.keywords}
            onChange={(e) => set("keywords", e.target.value)}
          />
        </Row>
        <Row label="Locations" htmlFor="pref-locations" help="Comma-separated cities, regions or countries.">
          <Input
            id="pref-locations"
            placeholder="e.g. Stockholm, Gothenburg"
            value={form.locations}
            onChange={(e) => set("locations", e.target.value)}
          />
        </Row>
        <Row
          label="Work arrangement"
          help="Sources can only be asked for remote jobs; hybrid and on-site count in the fit score."
        >
          <div className="seg" role="group" aria-label="Work arrangement">
            {REMOTE_OPTIONS.map((o) => (
              <button
                key={o.value}
                type="button"
                aria-pressed={form.remotePreference === o.value}
                onClick={() => set("remotePreference", o.value)}
              >
                {o.label}
              </button>
            ))}
          </div>
        </Row>
        <Row label="Employment types" help="Select all that apply. None selected means any.">
          <fieldset>
            <legend className="sr-only">Employment types</legend>
            <div className="flex flex-wrap gap-1.5">
              {EMPLOYMENT_OPTIONS.map((o) => (
                <button
                  key={o.value}
                  type="button"
                  className="chk"
                  aria-pressed={form.employmentTypes.includes(o.value)}
                  onClick={() => toggle("employmentTypes", o.value)}
                >
                  <Check className="size-3.5" aria-hidden />
                  {o.label}
                </button>
              ))}
            </div>
          </fieldset>
        </Row>
      </SettingsCard>

      <SettingsCard
        title="Salary"
        description="Used in the fit score. A posting that pays below your minimum gets a warning. Optional."
      >
        <Row label="Range" htmlFor="salary-min" help="Use the same period as the postings you look at (usually per month in Sweden).">
          <div className="flex flex-wrap items-center gap-2">
            <Input
              id="salary-min"
              type="number"
              inputMode="numeric"
              min={0}
              step={1000}
              value={form.salaryMin}
              onChange={(e) => set("salaryMin", e.target.value)}
              placeholder="Minimum"
              aria-label="Minimum salary"
              className="w-36 tabular-nums"
            />
            <span className="text-muted-foreground" aria-hidden>
              –
            </span>
            <Input
              id="salary-max"
              type="number"
              inputMode="numeric"
              min={0}
              step={1000}
              value={form.salaryMax}
              onChange={(e) => set("salaryMax", e.target.value)}
              placeholder="No maximum"
              aria-label="Maximum salary"
              className="w-36 tabular-nums"
            />
            <Input
              id="currency"
              type="text"
              value={form.currency}
              onChange={(e) => set("currency", e.target.value.toUpperCase())}
              maxLength={3}
              placeholder="SEK"
              aria-label="Currency"
              className="w-20 uppercase"
            />
          </div>
        </Row>
      </SettingsCard>

      <SettingsCard
        title="Exclusions"
        description="Discovery skips matching jobs, and they are never prepared automatically. Jobs already in your list get a warning."
      >
        <Row
          label="Companies"
          htmlFor="custom-excluded-company"
          help="A job is skipped when its company name contains one of these as a whole word."
        >
          <TagInput
            id="custom-excluded-company"
            values={form.excludedCompanies}
            onChange={(next) => set("excludedCompanies", next)}
            placeholder="Add a company and press Enter"
            emptyText="No companies excluded."
          />
        </Row>
        <Row
          label="Title keywords"
          htmlFor="custom-excluded-keyword"
          help="A job is skipped when its title contains one of these words."
        >
          <TagInput
            id="custom-excluded-keyword"
            values={form.excludedKeywords}
            onChange={(next) => set("excludedKeywords", next)}
            placeholder="Add a word and press Enter"
            emptyText="No title keywords excluded."
            lowercase
          />
          {KEYWORD_SUGGESTIONS.some((s) => !form.excludedKeywords.includes(s)) ? (
            <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
              <span className="text-[12px] text-muted-foreground">Suggestions:</span>
              {KEYWORD_SUGGESTIONS.filter((s) => !form.excludedKeywords.includes(s)).map((s) => (
                <button
                  key={s}
                  type="button"
                  onClick={() => toggle("excludedKeywords", s)}
                  aria-label={`Exclude titles with ${s}`}
                  className="inline-flex h-6 items-center gap-1 rounded-full border border-dashed border-border px-2 text-[12px] text-text-2 transition-colors hover:border-primary hover:text-primary"
                >
                  <Plus className="size-3" aria-hidden />
                  {s}
                </button>
              ))}
            </div>
          ) : null}
        </Row>
      </SettingsCard>

      {/* Save bar: floats at the bottom of the viewport while the form scrolls. */}
      <div className="sticky bottom-3 z-10 rounded-lg border border-border bg-card/95 px-4 py-2.5 shadow-modal backdrop-blur">
        <div className="flex flex-wrap items-center justify-end gap-3">
          <span className={cn("text-[13px]", dirty ? "font-medium text-warning" : "text-muted-foreground")} aria-live="polite">
            {dirty ? "Unsaved changes" : "All changes saved"}
          </span>
          {dirty ? (
            <Button type="button" variant="default" onClick={() => setForm(saved)} disabled={saving}>
              Discard
            </Button>
          ) : null}
          <Button type="submit" loading={saving} loadingText="Saving…" disabled={!dirty}>
            <Save className="size-4" aria-hidden /> Save changes
          </Button>
        </div>
      </div>
    </form>
  );
}

function SettingsCard({ title, description, children }: { title: string; description: string; children: React.ReactNode }) {
  return (
    <Card className="overflow-hidden">
      <div className="border-b border-line-soft px-5 py-4">
        <h2 className="text-section-heading text-foreground">{title}</h2>
        <p className="mt-0.5 text-[13px] text-muted-foreground">{description}</p>
      </div>
      <div className="divide-y divide-line-soft">{children}</div>
    </Card>
  );
}

function Row({
  label,
  help,
  htmlFor,
  children,
}: {
  label: string;
  help?: string;
  htmlFor?: string;
  children: React.ReactNode;
}) {
  return (
    <div className="grid gap-x-8 gap-y-2 px-5 py-4 md:grid-cols-[minmax(0,240px)_minmax(0,1fr)]">
      <div>
        {htmlFor ? (
          <label htmlFor={htmlFor} className="text-label text-foreground">
            {label}
          </label>
        ) : (
          <span className="text-label text-foreground">{label}</span>
        )}
        {help ? <p className="mt-0.5 text-[12.5px] leading-snug text-muted-foreground">{help}</p> : null}
      </div>
      <div className="min-w-0">{children}</div>
    </div>
  );
}

/** Removable chips plus an input that adds a value on Enter or comma. */
function TagInput({
  id,
  values,
  onChange,
  placeholder,
  emptyText,
  lowercase = false,
}: {
  id: string;
  values: string[];
  onChange: (next: string[]) => void;
  placeholder: string;
  emptyText: string;
  lowercase?: boolean;
}) {
  const [draft, setDraft] = useState("");
  const add = () => {
    const raw = draft.trim();
    const value = lowercase ? raw.toLowerCase() : raw;
    if (value && !values.some((v) => v.toLowerCase() === value.toLowerCase())) onChange([...values, value]);
    setDraft("");
  };
  return (
    <div className="space-y-2.5">
      {values.length > 0 ? (
        <ul className="flex flex-wrap gap-1.5" role="list">
          {values.map((v) => (
            <li key={v}>
              <span className="inline-flex h-7 items-center gap-1 rounded-full bg-sunken pl-2.5 pr-1 text-[13px] text-foreground">
                {v}
                <button
                  type="button"
                  onClick={() => onChange(values.filter((x) => x !== v))}
                  className="flex size-5 items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-border hover:text-foreground"
                  aria-label={`Remove ${v}`}
                >
                  <X className="size-3" aria-hidden />
                </button>
              </span>
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-[13px] text-muted-foreground">{emptyText}</p>
      )}
      <div className="flex max-w-md gap-2">
        <Input
          id={id}
          value={draft}
          placeholder={placeholder}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" || e.key === ",") {
              e.preventDefault();
              add();
            }
          }}
        />
        <Button type="button" variant="default" onClick={add} disabled={draft.trim() === ""}>
          Add
        </Button>
      </div>
    </div>
  );
}
