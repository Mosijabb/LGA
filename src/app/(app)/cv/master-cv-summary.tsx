import { BookOpen, Briefcase, GraduationCap, Languages } from "lucide-react";

import { Badge } from "@/components/ui/badge";

/**
 * Read-only summary of the Master CV content (the canonical, structured
 * profile used for matching). Reads `contentJson` defensively: canonical keys
 * (`employment`, `research`) first, legacy keys (`experience`, `publications`)
 * as a fallback, and the legacy `extractedText` snapshot when there is no
 * structured content at all.
 */

type Row = Record<string, unknown>;

function rows(value: unknown): Row[] {
  return Array.isArray(value) ? value.filter((v): v is Row => Boolean(v) && typeof v === "object") : [];
}

function strings(value: unknown): string[] {
  return Array.isArray(value) ? value.filter((v): v is string => typeof v === "string" && v.trim().length > 0) : [];
}

function text(value: unknown): string | null {
  return typeof value === "string" && value.trim().length > 0 ? value.trim() : null;
}

function year(value: unknown): string | null {
  if (typeof value !== "string" && !(value instanceof Date) && typeof value !== "number") return null;
  const d = new Date(value);
  return Number.isNaN(d.getTime()) ? null : String(d.getFullYear());
}

export interface MasterCvContentView {
  objective: string | null;
  skills: string[];
  employment: Array<{ title: string; company: string | null; period: string | null }>;
  education: Array<{ degree: string; detail: string | null }>;
  research: string[];
  languages: string[];
  legacyText: string | null;
}

/** Normalize stored Master CV content into what the summary renders. */
export function readMasterCvContent(contentJson: unknown, careerObjective: string | null | undefined): MasterCvContentView {
  const c = (contentJson && typeof contentJson === "object" ? contentJson : {}) as Row;
  const employment = rows(c.employment).length > 0 ? rows(c.employment) : rows(c.experience);
  const researchSource: unknown[] = Array.isArray(c.research) && c.research.length > 0
    ? c.research
    : Array.isArray(c.publications) ? c.publications : [];
  // Canonical research entries are `{ title }`; legacy publications are strings.
  const research = researchSource
    .map((r) => (typeof r === "string" ? text(r) : r && typeof r === "object" ? text((r as Row).title) : null))
    .filter((t): t is string => t !== null);
  return {
    objective: text(careerObjective) ?? text(c.careerObjective) ?? text(c.summary),
    skills: strings(c.skills),
    employment: employment
      .map((e) => {
        const title = text(e.title) ?? text(e.role) ?? text(e.position);
        if (!title) return null;
        const start = year(e.startDate ?? e.start);
        const end = e.isCurrent === true ? "now" : year(e.endDate ?? e.end);
        return {
          title,
          company: text(e.company),
          period: start ? `${start}–${end ?? "now"}` : null,
        };
      })
      .filter((e): e is NonNullable<typeof e> => e !== null),
    education: rows(c.education)
      .map((e) => {
        const degree = text(e.degree);
        if (!degree) return null;
        const field = text(e.fieldOfStudy) ?? text(e.field);
        const institution = text(e.institution);
        const graduated = typeof e.graduationYear === "number" ? String(e.graduationYear) : null;
        return { degree: field ? `${degree}, ${field}` : degree, detail: [institution, graduated].filter(Boolean).join(" · ") || null };
      })
      .filter((e): e is NonNullable<typeof e> => e !== null),
    research,
    languages: rows(c.languages)
      .map((l) => {
        const name = text(l.language);
        return name ? `${name}${text(l.proficiency) ? ` (${l.proficiency})` : ""}` : null;
      })
      .filter((l): l is string => l !== null),
    legacyText: text(c.extractedText),
  };
}

export function hasStructuredContent(view: MasterCvContentView): boolean {
  return view.skills.length + view.employment.length + view.education.length + view.research.length > 0;
}

function Block({ icon: Icon, title, children }: { icon: typeof Briefcase; title: string; children: React.ReactNode }) {
  return (
    <section className="space-y-2">
      <h4 className="flex items-center gap-1.5 text-[12px] font-semibold uppercase tracking-[0.04em] text-muted-foreground">
        <Icon className="size-3.5" aria-hidden />
        {title}
      </h4>
      {children}
    </section>
  );
}

const SKILL_LIMIT = 18;

export function MasterCvSummary({ view }: { view: MasterCvContentView }) {
  if (!hasStructuredContent(view)) {
    return view.legacyText ? (
      <div className="max-h-64 overflow-y-auto whitespace-pre-wrap rounded border border-border bg-background p-4 text-[13px] leading-relaxed text-text-2">
        {view.legacyText.slice(0, 800)}
        {view.legacyText.length > 800 ? "…" : null}
      </div>
    ) : (
      <p className="text-[13px] text-muted-foreground">
        No profile content yet. Import a CV and choose <strong className="font-semibold text-foreground">Build Master CV</strong>.
      </p>
    );
  }

  return (
    <div className="space-y-5">
      {view.skills.length > 0 ? (
        <Block icon={BookOpen} title={`Skills (${view.skills.length})`}>
          <ul className="flex flex-wrap gap-1.5">
            {view.skills.slice(0, SKILL_LIMIT).map((skill) => (
              <li key={skill}>
                <Badge variant="neutral" className="font-normal">{skill}</Badge>
              </li>
            ))}
            {view.skills.length > SKILL_LIMIT ? (
              <li>
                <Badge variant="outline" className="font-normal">+{view.skills.length - SKILL_LIMIT} more</Badge>
              </li>
            ) : null}
          </ul>
        </Block>
      ) : null}

      {view.employment.length > 0 ? (
        <Block icon={Briefcase} title="Experience">
          <ul className="space-y-2">
            {view.employment.slice(0, 5).map((e, i) => (
              <li key={`${e.title}-${i}`} className="flex items-baseline justify-between gap-3 text-[13px]">
                <span className="min-w-0">
                  <span className="block truncate font-medium text-foreground">{e.title}</span>
                  {e.company ? <span className="block truncate text-muted-foreground">{e.company}</span> : null}
                </span>
                {e.period ? <span className="flex-none tabular-nums text-[12px] text-muted-foreground">{e.period}</span> : null}
              </li>
            ))}
          </ul>
        </Block>
      ) : null}

      {view.education.length > 0 ? (
        <Block icon={GraduationCap} title="Education">
          <ul className="space-y-2">
            {view.education.map((e, i) => (
              <li key={`${e.degree}-${i}`} className="text-[13px]">
                <span className="block font-medium text-foreground">{e.degree}</span>
                {e.detail ? <span className="block text-muted-foreground">{e.detail}</span> : null}
              </li>
            ))}
          </ul>
        </Block>
      ) : null}

      {view.research.length > 0 || view.languages.length > 0 ? (
        <div className="grid gap-5 sm:grid-cols-2">
          {view.research.length > 0 ? (
            <Block icon={BookOpen} title={`Research (${view.research.length})`}>
              <ul className="space-y-1 text-[13px] text-text-2">
                {view.research.slice(0, 3).map((r) => (
                  <li key={r} className="line-clamp-2">{r}</li>
                ))}
              </ul>
            </Block>
          ) : null}
          {view.languages.length > 0 ? (
            <Block icon={Languages} title="Languages">
              <p className="text-[13px] text-text-2">{view.languages.join(", ")}</p>
            </Block>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
