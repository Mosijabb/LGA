# Task — Job search relevance & job-source setup

## Symptom reported
1. Searching returns irrelevant results.
2. The Job Sources page lists many providers as "not configured".

## Root causes found

### 1. Irrelevant results — search terms were not reaching most sources
- `SearchQueryContext` carries `query` + `keywords`, but every source used a
  different parameter name (`q`, `what`, `search`, `keywords`, `Keyword`) and
  several passed only `query.query`, ignoring `keywords` entirely.
- The Discover screen splits comma input into `query` (whole string) + `keywords`
  (split terms). Sources that ignored `keywords` only ever saw the full string.
- JobTech JobStream/JobTech Links and RemoteOK also mishandled the joined terms.
- `remote` / `employmentTypes` were accepted by the runner but only a few
  connectors forwarded them.

### 2. Job Sources "not configured" noise
- The page lists every registry provider. Providers needing an API key were
  shown with the same neutral "Not configured" badge as free ones, so the list
  looked broken/unusable.
- There was no one-click way to enable the keyless default sources; the
  `/api/settings/quick-setup` endpoint existed but had no UI and its
  `testConnections` path was a dead stub.

## Changes
- `src/lib/search/connectors.ts`
  - Added `keywordTerms` / `searchString` helpers that combine `query` and
    `keywords` (deduped, trimmed, space-joined).
  - Every connector now forwards the joined terms: Arbetsförmedlingen `q`,
    Lever `q`, Adzuna `what`, Himalayas/Remotive/Jobicy/Arbeitnow `search`,
    EURES `keywords`, Bundesagentur `what`, USAJOBS `Keyword`,
    JobTech JobStream/JobTech Links `q`.
  - Removed stale per-source `config.config.query` overrides that could shadow
    the user's per-run terms.
  - RemoteOK filters client-side on the joined terms (no longer only `query`).
- `src/app/api/settings/quick-setup/route.ts`
  - Implemented the previously empty `testConnections` step: tests every saved
    connection, persists `lastSyncStatus/lastError`, and returns a `tested`
    array with per-source outcome.
- `src/app/settings/settings-sources-section.tsx`
  - New "Enable default sources" button (calls quick-setup with tests).
  - Distinguishes "Needs credential" for credential-requiring providers so they
    no longer look identical to unconfigured free sources.
- `src/app/discover/page.tsx` + `discover-client.tsx`
  - Prefills the search box/location/work-setup with the workspace's saved
    preferences so configured keywords/locations are applied.
  - Sends `remote` and `employmentTypes` on each run; added UI controls for both.

## Tests
- `tests/unit/search/job-sources.test.ts` — added 13 tests asserting every
  connector forwards the joined `query` + `keywords` (and a location), plus a
  RemoteOK client-side filter test.
- `tests/unit/api/quick-setup-route.test.ts` — new; enables defaults, tests
  connections, reports failures without throwing.

## Verification
- `npx vitest run` → **441/441 pass** (57 files), including the new
  `job-sources` (25) and `quick-setup-route` (3) tests.
- `npx tsc --noEmit` → no errors in any changed file.
- ESLint clean on all changed files.
- The live-network Greenhouse integration test passed on the final full run
  (it intermittently hits a 5 s timeout when the network is slow/unreachable).

## Pre-existing issues NOT touched (out of scope, still present)
- `src/app/settings/preferences/preferences-client.tsx` and
  `src/features/cv-review/CvReviewPanel.tsx` have syntax errors; the app does not
  build (`next build` also fails on `src/app/jobs/page.tsx` missing
  `./jobs-client` and `activity-client.tsx` missing `formatDateTime`). None of
  these files are in this change.