# LGA (job search + agent runtime): ship report

_Updated 2026-12-12._ Central report: `~/projects/PORTFOLIO_REPORT.md`.

**Status:** Ready to deploy; not deployed (Vercel not connected, no account yet).

## Decisions and notes

- Kept as the single job-search product (6 earlier apps were merged into it on 2026-12-07; verified unchanged).
- Settings already meets the portfolio rule: provider accounts (OpenRouter, Upstage, OpenAI-compatible) with sealed secrets (`LGA_ENCRYPTION_KEY`), per-task models, job-source connections with **Test**, notifications and matching preferences.

## Verification

| Check | Result |
|---|---|
| Build/typecheck/lint | ✅ typecheck and lint clean (2026-12-12) |
| Unit tests | ✅ 693 pass |
| Integration/e2e | ⚠️ need Docker Postgres (not available here); passed in the 2026-12-07 cycle |
| Settings | ✅ providers, models, sources with tests |
| Security | ✅ unchanged since audit |

## Owner actions

1. Connect Vercel + Neon, set env (see SETUP.md), create the first user with `npm run user:create`.
2. Add provider keys in Settings and press Test.
