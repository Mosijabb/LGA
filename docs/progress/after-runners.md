# Fire-and-forget runners → `after()` from `next/server`

## Change
Replaced the two fire-and-forget runner starts with `after(...)` so Vercel keeps
the function running after the response is sent. Response bodies are unchanged.

- `src/app/api/search/run/route.ts` — `void executeDiscoveryRun({...}).catch(...)` →
  `after(() => executeDiscoveryRun({...}).catch(...))`.
- `src/app/api/jobs/match/route.ts` — `void executeMatchRun({...}).catch(...)` →
  `after(() => executeMatchRun({...}).catch(...))`.

The `.catch(...)` logging is kept inside the `after` task so background failures
still log. `after` is imported from `next/server` (Next 16.4.6).

Note: the original `executeDiscoveryRun` call also passed `sourceIds`, which
`executeDiscoveryRun` does not read (it re-reads enabled sources and applies an
empty `sourceIds` as "no filter"). To keep the change minimal and behaviour
equivalent, that unused argument was dropped rather than changing the runner.

## Test fix
`tests/unit/api/job-match-route.test.ts` now mocks `next/server`'s `after` with a
spy that runs the task (and a `callHandler` that awaits it), because the tests
call the handler directly — outside the request scope the real `after` requires.
This preserves the existing assertions (runner still called with the same args).

## Verification
- `npx vitest run tests/unit` → 44 files / 366 tests pass.
- `npx tsc --noEmit` → only the 9 pre-existing errors in
  `preferences-client.tsx` and `CvReviewPanel.tsx` (identical on a clean
  checkout; none in changed files).
- `next build` → fails with 2 pre-existing errors (`./jobs-client` missing and
  malformed JSX in `preferences-client.tsx`), identical with these changes
  stashed.

## Not changed / out of scope
- `src/lib/workspace/context.ts` and `tests/unit/workspace/` were already dirty
  before this task.
- No `runMatch` call exists anywhere; the match runner is `executeMatchRun`.
- Docs (`README-DESCRIPTION.md`, `ARCHITECTURE.md`, progress notes) still say
  "fire-and-forget"; not updated as it was out of scope.