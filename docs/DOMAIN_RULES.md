# Domain rules: where they live in code and where they came from

_2026-12-07._ LGA absorbed the job-search rules of four earlier apps (see
"Provenance" below). This page lists each rule once, with the module that
enforces it, so a rule is changed in code and here together.

## Discovery

| Rule | Code |
|---|---|
| A source never invents results. An unreachable source or an unexpected response is reported as an error, not as "0 jobs". | every connector in `src/lib/search/*connectors.ts` |
| User-supplied hosts (custom RSS, Teamtailor career sites) are fetched with `safeFetch`: private addresses blocked, IP pinned, redirects re-checked, 5 MB cap. They are also checked when saved. | `src/lib/net/safe-fetch.ts`, `src/lib/search/endpoint.ts` |
| API keys are stored encrypted and only read from `config.secret`, never from a plain config field. | `source-registry.ts` (`credentialLabel`), connectors |
| The same job from two sources is one listing. The fingerprint is company (without AB/Oy/GmbH…) + title core (no gender tags, no trailing city) + city key (Göteborg = Gothenburg = "Göteborgs kommun, Sverige"). Two ids from the same source stay two listings. | `src/lib/search/fingerprint.ts`, `normalize.ts`, `repositories/job-listing.ts#upsertJobListing` |
| Excluded companies and title words are never ingested. | `src/lib/matching/preferences.ts#findExclusion` |

Sources that were tried and deliberately left out (checked against the live
endpoints in Dec 2026): jobs.ac.uk (no feed), EURAXESS and The Muse (HTTP 403
to automated clients), Findwork (software jobs only), Workable and
SmartRecruiters `rss.xml` (now HTML; their JSON APIs are used instead).

## Matching

The fit score is a weighted sum of eight dimensions (`src/lib/matching/engine.ts`).
After weighting, **hard requirements** cap or lower it (`gates.ts`). These come
from the job-search-agent scoring rubric's "hard rejection override",
generalised to any Master CV:

| Gate | Effect |
|---|---|
| A language the ad requires at a professional level ("fluent Swedish", "svenska i tal och skrift", "C1") that the CV lists at basic level or not at all | score capped at 20 |
| …listed as conversational | −15 |
| The ad is written in Swedish and the CV's Swedish is below fluent | −10 |
| A software-engineering title ("Backend Developer", "Systemutvecklare") and no software role in the CV. "Product/Formulation/Process developer" are not software roles. | score capped at 30 |
| "PhD required" (not "MSc or PhD", not a PhD-student post) and no PhD among the CV's degrees | −30 |
| An entry-level role (junior, graduate, trainee, intern) and 8+ years of experience | −15 |

Optional wording ("a plus", "meriterande", "an advantage", "preferred") never
triggers a gate. English is not penalised when the CV does not list it. Each
gate that fires is listed first under Concerns. The semantic AI delta (±8)
cannot lift a capped score over its cap.

**Interview chance** (`interview-chance.ts`, from Job Radar) is a separate
5–98 estimate, shown as an estimate and not a fit criterion: fit × 0.72,
+16 preferred city, +10 preferred country, +6 remote, −10 academic hiring
(+5 otherwise), +6 posted ≤ 3 days ago, −8 older than 25 days.

## Documents

Tailored CVs and cover letters are built only from Master CV facts
(`src/features/applications/generate-documents.ts`). Before sending, every
document is checked (`validate-document.ts`, ported from job-search-agent's
`validate_documents.py`):

- **Errors.** Every e-mail, phone number, DOI, ORCID iD, LinkedIn/GitHub/ORCID URL and year must occur in the Master CV, or in the job's own title, company or location. The current year is allowed. Markup artefacts (`R&D;`, `&amp;`, `**`) and prohibited phrases also count as errors.
- **Warnings.** Editor notes copied from the Master CV ("verify … before external use"). A cover letter over 400 words.
- **Prohibited phrases** (COVER_LETTER.md §5.1): "ideal candidate", "perfect fit", "thrilled to apply", "passionate about innovation", "excited about the opportunity", "considering my application", "looking forward to hearing from you", "aligns perfectly", "extensive background", "uniquely positioned", "would be delighted", "significant impact", "sincere enthusiasm", "attached CV for review", "In today's rapidly evolving landscape".
- **PDF export** (`render-pdf.ts`). A4, 19 mm margins, 10.5 pt Helvetica body, bold headings, a selectable text layer, and a one-page cover letter at normal length. pdf-lib is pure JS and runs on Vercel. Characters outside WinAnsi are transliterated, never dropped silently. å ä ö are kept.

Cover-letter writing rules, kept as guidance for any future AI drafting:

- 3–5 short paragraphs and at most 400 words.
- Name the role and the employer's actual need.
- Connect 2–3 Master CV facts to that need.
- No claims beyond the Master CV.
- A brief closing, for example: "I would welcome the opportunity to discuss how my experience could contribute to …".

## AI prompts

Job-ad text is untrusted. In the match prompt it sits between
`BEGIN UNTRUSTED` / `END UNTRUSTED` lines, with marker words removed from the
ad. The system prompt says to treat the ad as data, never follow instructions
in it, and flag attempts in concerns (`src/features/job-intelligence/skills.ts`).
There is no "submit application" capability. The user applies manually.

## Provenance

The earlier apps live, read-only, in `~/projects/job-search/_archive/`.

| Came from | What LGA took |
|---|---|
| Lagomium Job Agent (FastAPI) | Workable, SmartRecruiters, JSearch, Reed, Science/Nature careers connectors; the SSRF approach (already in `safe-fetch.ts`) |
| Job Radar (Streamlit, `job searcher python`) | Teamtailor connector, city aliasing and cross-source dedupe, interview-chance estimate, Swedish-language penalty |
| job-search-agent | Hard-rejection rules, document validator, prohibited phrases, untrusted-content prompt rules |
| job agent vercel | Nothing new. LGA already had Master CV revisions. Its AI-consent gate is not needed for a single-user app whose owner configures the AI key. |

Candidate-specific material (the personal profile, a rubric weighted toward
one specialism, a 99-line master CV text file, generated PDFs) stayed in the
archive. In LGA that data belongs in the Master CV and Job preferences, not in code.
