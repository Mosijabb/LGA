# 04 — Architecture

- Read `ARCHITECTURE.md` before architectural changes.
- Keep domain logic separate from UI and from shared infrastructure.
- Keep secrets server-side.
- Preserve server/client boundaries: "use client" only where interactivity, browser APIs or
  client state require it.
- Never let `lib/openrouter` be reachable from the client bundle.