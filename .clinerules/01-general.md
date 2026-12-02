# 01 — General rules

- Follow the approved architecture. Do not redesign it.
- Change only what is requested.
- Do not rewrite working code unnecessarily.
- Ask before adding a dependency, and check whether it is already available.
- Keep the template reusable: avoid application-specific assumptions in shared code.
- Never expose secrets. The API key lives in server-only code only.
- Do not fabricate test results. Report only what was actually executed.
- If a requirement cannot be completed, document it rather than silently skipping it.