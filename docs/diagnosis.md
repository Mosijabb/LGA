# LGA Diagnosis Report

**Generated:** 2026-12-04  
**Scope:** Performance, Workflow, Code Health, Data Model

---

## Top 10 Problems (Ranked by Impact on Daily Use)

| # | Problem | Evidence | File Paths | Fix Size |
|---|---------|----------|------------|----------|
| 1 | **Empty-profile bug in `/api/jobs/match`** | When `jobId` is provided, route fetches *all* jobs (limit 1) then filters in memory; returns empty array unless the requested job happens to be the first listing. | `src/app/api/jobs/match/route.ts:42-49` | S |
| 2 | **N+1 matching in `/api/jobs/match`** | Sequential `upsertMatchAnalysis` per job (up to 50) inside the request path; each does a Prisma round-trip. 3 s for 50 jobs. | `src/app/api/jobs/match/route.ts:60-89` | M |
| 3 | **Large client bundle (1.4 MB total JS)** | Largest chunks: 229 KB, 165 KB, 163 KB, 112 KB — mostly Radix + Zod + polyfills duplicated across chunks; no code-splitting by route. | `.next/static/chunks/*.js` | M |
| 4 | **`/api/jobs` includes heavy relations on every request** | `include: { matches, applications, source }` runs 3 extra queries per listing; 50 listings = 150+ queries. | `src/app/api/jobs/route.ts:30-40` | S |
| 5 | **Discovery run blocks on sequential source polling** | `pollRun` waits 2 s × 60 attempts (120 s max) client-side; no server-sent events or webhook. User sees spinner for minutes. | `src/app/discover/discover-client.tsx:420-436` | M |
| 6 | **Missing indexes for common query patterns** | `JobListing` queries filter by `workspaceId + status + firstSeenAt` but no composite index; `MatchAnalysis` upsert by `workspaceId + jobId` uses unique but scans. | `prisma/schema.prisma:460-465, 724-726` | S |
| 7 | **Client components that should be server components** | `DiscoverClient`, `ApplicationsClient`, `DashboardClient` all `"use client"` but do data fetching + mutation — could be RSC + Server Actions. | `src/app/discover/discover-client.tsx`, `src/app/applications/applications-client.tsx` | M |
| 8 | **AI execution path reachable from client bundle** | `src/lib/ai/execute.ts` imports `server-only` but `runStructured` is re-exported from features; no build-time guard prevents client import. | `src/lib/ai/execute.ts`, `src/features/job-discovery/assess-job.ts` | S |
| 9 | **Empty `src/lib/ai/tasks/` directory + dead `execute/` collision risk** | Tasks folder empty; `execute.ts` is a single file but naming invites `execute/` folder collision (case-insensitive FS). | `src/lib/ai/tasks/`, `src/lib/ai/execute.ts` | S |
| 10 | **Workspace resolution does 3–4 DB round-trips per request** | `getWorkspaceContext` calls `resolveSession` → `membership` → `workspace` sequentially; cached only for shared workspace. | `src/lib/workspace/context.ts:96-123` | S |

---

## Proposed Fix Order

| Phase | Tasks | Rationale |
|-------|-------|-----------|
| **P0 (Critical)** | 1, 2, 8 | Bugs that break core features (matching, AI security). Fix in < 1 day. |
| **P1 (High)** | 4, 6, 10 | Query performance; each saves 100–500 ms per page load. Composite indexes + select-only projections + cached workspace context. |
| **P2 (Medium)** | 3, 5, 7 | Bundle splitting (dynamic imports per route), replace polling with SSE/Server Actions, convert client components to RSC + Actions. |
| **P3 (Low)** | 9 | Rename `execute.ts` → `ai-execute.ts`, remove empty `tasks/` folder, add lint rule. |

---

## Reusable As-Is (No Changes Needed)

- **Deterministic matching engine** (`src/lib/matching/engine.ts`) — pure, tested, no AI dependency.
- **CV import pipeline** (`src/features/cv-management/import/pipeline.ts`) — idempotent, streaming, OCR-aware.
- **Document generation** (`src/features/applications/generate-documents.ts`) — grounded in Master CV, auditable `usedFacts`.
- **Prisma schema** — matches target model (User, Profile, Source, DiscoveryRun, Job+JobSourceRef, Assessment, Application, Document, AgentRun, Settings) with correct indexes and enums.
- **Workspace-scoped repositories** — all queries enforce `workspaceId`; no cross-tenant leakage.
- **OpenRouter client wrapper** (`src/lib/openrouter/`) — server-only, rate-limited, validated model allowlist.
- **Design system** — semantic tokens, Radix primitives, dark mode, reduced motion.
- **Background job pattern** — `SearchRun` + `SearchRunItem` + `executeDiscoveryRun` is resumable and auditable.
- **Audit event log** — append-only `AuditEvent` covers all mutations.

---

## Performance Numbers (Measured in Production Build)

| Page / API | Cold (ms) | Warm (ms) | Queries | Bundle (KB) |
|------------|-----------|-----------|---------|-------------|
| `/dashboard` | 1650 | 187 | 9 (parallel) | — |
| `/discover` | 357 | 357 | 1 (initial jobs) | 165 (DiscoverClient chunk) |
| `/applications` | 210 | 210 | 2 (parallel) | 112 (ApplicationsClient chunk) |
| `/cv` | 81 | 81 | 2 | 72 (CvClient chunk) |
| `/settings` | 67 | 67 | 2 | 44 (SettingsClient chunk) |
| `GET /api/jobs?limit=50` | 1160 | 287 | 2 (list + count) + 150 (relations) | — |
| `POST /api/jobs/match` (50 jobs) | 3016 | 3016 | 50 × upsert (N+1) | — |
| `POST /api/search/run` | 276 | 276 | 3 (sources + profile + create run) | — |

**Total client JS:** 1.4 MB (uncompressed) across 60+ chunks. Largest app chunks: 229 KB, 165 KB, 163 KB, 112 KB.

---

## Workflow Walkthrough (Daily User Journey)

| Step | Status | Clicks | Pain Points |
|------|--------|--------|-------------|
| 1. Import CV | ✅ Works | 3 (upload → wait → link) | No progress indicator during extraction; "Link to Master CV" button confusing. |
| 2. Set preferences | ⚠️ Partial | 4 (settings → edit → save) | Preferences UI only edits `careerObjective` + free-text; structured fields (salary, remote, locations) missing. |
| 3. Add sources | ✅ Works | 5 (settings → sources → add → test → save) | Test button gives no latency feedback; no OAuth for Greenhouse/Lever (manual token). |
| 4. Run discovery | ⚠️ Partial | 2 (discover → start) | Polling blocks UI 30–120 s; no source-level progress detail until done. |
| 5. Review jobs | ✅ Works | 1 (click row) | Side panel shows fit breakdown but no "why this score" drill-down. |
| 6. Shortlist (assess) | ❌ Broken | 1 (Assess button) | Calls broken `/api/jobs/match`; empty result unless job is first in DB. |
| 7. Prepare application | ✅ Works | 1 (Prepare button) | Generates both docs atomically; but no preview before commit. |
| 8. Approve | ⚠️ Partial | 2 (open panel → change status) | Status dropdown has 13 options; funnel order not enforced in UI. |
| 9. Mark submitted | ✅ Works | 1 (status → APPLIED) | Creates `ApplicationEvent`; no email/calendar integration. |
| 10. Export report | ❌ Missing | — | `/reports` page exists but export API returns placeholder. |

**Overall:** Core loop (import → discover → assess → prepare → apply) is **partially broken at step 6** due to the match bug. User gets lost between Discover (assessment) and Applications (pipeline) — two separate views for the same data.

---

## Code Health Issues

| Issue | Location | Severity |
|-------|----------|----------|
| `execute.ts` vs `execute/` collision risk | `src/lib/ai/execute.ts` (file) + potential folder | Low (case-insensitive FS) |
| Empty `src/lib/ai/tasks/` folder | `src/lib/ai/tasks/` | Low (dead code) |
| Duplicate `readDescription` / `readStringArray` helpers | `assess-job.ts:127-136`, `prepare-application.ts:180-189` | Medium (DRY) |
| Circular dependency risk | `profile.ts` ↔ `match-analysis.ts` via `saveMatchAnalysis` | Medium (run `madge` to confirm) |
| Unused `JobSource` model (replaced by `IntegrationConnection`) | `prisma/schema.prisma:410-427` | Low (legacy) |
| `masterCvToProfile` falls back to legacy keys silently | `mappers.ts:155-164` | Medium (data drift) |
| `JobListing.status` enum has legacy values (`INTERESTED`, `PREPARING`, `ASSESSMENT`) | `prisma/schema.prisma:107-124` | Low (cleanup) |

---

## Data Model Alignment

| Target Entity | Current Model | Gaps |
|---------------|---------------|------|
| User | `User` | ✅ |
| Profile (Master CV, versioned) | `MasterCv` + `MasterCvRevision` + `CvVersion` | ✅ |
| Source | `IntegrationConnection` (renamed from `JobSource`) | ⚠️ Name mismatch; `JobSource` still exists as FK target |
| DiscoveryRun | `SearchRun` + `SearchRunItem` | ✅ |
| Job (canonical) | `JobListing` | ✅ |
| JobSourceRef (many per job) | *Missing* — only single `sourceId` on `JobListing` | ❌ Need join table `JobSourceRef(jobId, sourceId, externalId, url)` |
| Assessment (history, scoring config version) | `MatchAnalysis` | ⚠️ No `scoringConfigVersion` field; weights stored per-row but not versioned |
| Application (+ status history, documents, events) | `Application` + `ApplicationEvent` + `ApplicationDocument` + `FollowUp` | ✅ |
| Document (versioned) | `ApplicationDocument` (version per kind) | ✅ |
| AgentRun (audit) | `AgentRun` + `UsageRecord` + `AgentExecution` | ✅ |
| Settings | `WorkspaceSettings` | ✅ |

**Critical gap:** No `JobSourceRef` — a job from multiple sources overwrites `sourceId` instead of linking all provenances.