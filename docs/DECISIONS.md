# Decisions

Decision log for the ship-readiness pass (2026-12-07). Each entry: what was
decided, and why.

## SSRF: one hardened fetch for user-supplied URLs
- **Decision:** `src/lib/net/safe-fetch.ts` (node:http/https, zero
  dependencies) is used by the RSS/custom-feed connector for both `test` and
  `fetch`; endpoints are also checked when saved or tested
  (`src/lib/search/endpoint.ts`). All other connectors keep plain `fetch`.
- **Why:** the feed URL is the only host a user controls; every other
  connector builds its URL on a hard-coded https provider origin (user input
  only reaches path segments/query values, which cannot change the host). The
  `lookup` option of node:http is the narrowest seam to pin the socket to the
  validated IP while keeping Host/SNI/certificate checks on the hostname, the
  same design as Atelier's pinned httpcore backend. Save-time checks give the
  user a clear error, but fetch-time checks are the real defence (DNS can
  change after saving; legacy rows were never validated).
- IPv4-mapped IPv6 is blocked outright (Node returns real IPv4 for A records,
  so a mapped answer is suspicious); NAT64 64:ff9b::/96 is judged by its
  embedded IPv4; only 2000::/3 global unicast is allowed for IPv6.

## Sessions require current membership
- **Decision:** `getWorkspaceContext` rejects (401) a session whose user is no
  longer a member of the session's workspace and deletes that session. It does
  not fall back to the shared workspace in that case.
- **Why:** removing a member must revoke access immediately; one query
  (membership + workspace name) replaces the previous two, so no extra cost.

## Minimum age for recovering executions
- **Decision:** 5 minutes (`MIN_RECOVERY_AGE_MS`), enforced twice: the route
  answers 400 below it, the runtime clamps to it.
- **Why:** recovery is for executions orphaned by a restart; healthy runs can
  take minutes. The default stays 10 minutes.

## One `fail()`
- **Decision:** `lib/api/response.fail` is the only implementation (status
  number or `ResponseInit`), always via `errorPayload`; `lib/api/handlers`
  re-exports it. `fail({message} as never, 4xx)` / `fail(new Error(..), 4xx)`
  call sites were replaced with proper `appErrors.*` so 4xx responses carry the
  right code and message.

## Workplace filter: Remote / Not remote / Not specified
- **Decision:** collapse the Jobs filter to what the data supports
  (`JobListing.isRemote` true / false / null). `HYBRID` and `ON_SITE` stay
  accepted by `/api/jobs` as legacy aliases for "not remote". Discover offers
  Any / Remote only (sources can only be asked for remote jobs).
- **Why not derive hybrid/on-site:** none of the 16 connectors reports a
  reliable workplace type; the only signals are free-text regexes on location
  and description, which would mislabel jobs. The Hybrid/On-site *preference*
  in Settings stays: matching uses it for the fit score.

## Rate limiter
- **Decision:** zero-dependency Upstash REST adapter (`fetch`, one MULTI/EXEC
  per hit: `SET NX PX`, `INCR`, `PTTL`; subject values hashed; fail closed with
  503). Used whenever both `UPSTASH_*` variables are set. In development one
  in-memory limiter per process. In production without Upstash the AI routes
  keep refusing (previous fail-closed behaviour) unless
  `RATE_LIMIT_PERSISTENT=true` accepts the in-memory fallback; startup logs a
  warning in every production configuration without Upstash.
- Also fixed: the factory used to build a new in-memory limiter per request,
  so no limit was ever enforced; limiters are now process singletons.

## Environment validation at startup
- **Decision:** `src/lib/env/validate.ts` + `src/instrumentation.ts` (same
  pattern as MosiTemplate). Production requires `DATABASE_URL`,
  `LGA_SESSION_SECRET` (≥ 32) and `LGA_ENCRYPTION_KEY` (≥ 32, different from
  the session secret); everything else is typed and cross-checked. Errors name
  variables only.
- `LGA_ENCRYPTION_KEY` is checked for length, not for "exactly 32 bytes", so
  an existing deployment with a longer passphrase keeps decrypting its stored
  secrets (the crypto module hashes non-32-byte keys).

## Migrations are not applied by the build
- **Decision:** keep `build = prisma generate && next build`; apply migrations
  explicitly with `npm run db:deploy` (SHIP_CHECKLIST.md §3). CI applies them
  to a fresh PostgreSQL on every push.
- **Why:** Vercel builds previews too; a migrating build would change the
  database from a preview and couple schema changes to deploy rollbacks.

## Design tokens
- Mobile drawer and dialog backdrops now use `--scrim` (was
  `bg-foreground/40`, a light veil in dark mode).
- `shadow-[var(--shadow)]`/`shadow-[var(--shadow-pop)]` → `shadow-subtle` /
  `shadow-modal` only where provably identical (compiled CSS rule bodies are
  identical; tailwind-merge groups both forms the same; the one conflict, Card
  `muted`, was restructured to render identically). Size values were not
  swapped: no exact-equivalent tokens exist (see DESIGN.md).

## Dark-mode primary for contrast
- **Decision:** dark `--primary` `#7c74f0` → `#918bf3` (hover `#8b84f2` →
  `#a29cf5`); light mode unchanged.
- **Why:** axe flagged `text-primary` on `bg-primary-soft` (active nav item,
  account avatar, selected rows, soft badges) at 3.74:1 on every page in dark
  mode (serious). Darkening `--primary-soft` enough would make it
  indistinguishable from the card background; lightening the accent to
  `#918bf3` gives 4.79:1 on soft and 6.1:1 on cards with the smallest visible
  change.
- The account-menu button had `aria-label="Account menu"` but visible text
  "MJ" (label-content-name-mismatch, serious): the initials are now
  `aria-hidden` and the name comes from sr-only text. (The initials are still
  hard-coded; non-blocking cosmetic issue in a single-user app.)

## Accessibility checks
- `@axe-core/playwright` (dev dependency) in `tests/e2e/a11y.spec.ts`: WCAG 2.1
  A/AA, light and dark, main pages + sign-in + mobile drawer; serious/critical
  violations fail. CI's e2e job now runs against a migrated PostgreSQL with a
  seeded user so the signed-in pages are actually scanned.
