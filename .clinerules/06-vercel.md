# 06 — Vercel

- Preserve Vercel compatibility.
- Do not rely on persistent memory, local file storage or background processes.
- Read configuration from environment variables; validate it on the server.
- Do not add a custom `vercel.json` unless a requirement justifies it.
- Changes to Vercel environment variables require a new deployment.