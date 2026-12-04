// ---------------------------------------------------------------------------
// Client helpers for job assessment and application preparation
// ---------------------------------------------------------------------------
// Thin wrappers over the assess and prepare routes. They return a plain result so
// UI components can show the server's safe message without parsing envelopes.
export interface AssessJobResult {
  ok: boolean;
  score?: number;
  message: string;
}

export interface PrepareJobResult {
  ok: boolean;
  applicationId?: string;
  message: string;
}

async function readMessage(res: Response, fallback: string): Promise<string> {
  const body = await res.json().catch(() => null);
  const message = body?.error?.message;
  return typeof message === "string" ? message : fallback;
}

/** Assess one job's fit against the Master CV. */
export async function assessJob(jobId: string): Promise<AssessJobResult> {
  try {
    const res = await fetch(`/api/jobs/${encodeURIComponent(jobId)}/assess`, { method: "POST" });
    if (!res.ok) return { ok: false, message: await readMessage(res, "Assessment failed.") };
    const body = await res.json();
    const score = Number(body?.data?.assessment?.score);
    return { ok: true, score, message: `Fit score ${score}.` };
  } catch {
    return { ok: false, message: "Assessment could not be completed." };
  }
}

/** Prepare a tailored CV and cover letter for a job that meets the threshold. */
export async function prepareJob(jobId: string): Promise<PrepareJobResult> {
  try {
    const res = await fetch(`/api/jobs/${encodeURIComponent(jobId)}/prepare`, { method: "POST" });
    if (!res.ok) return { ok: false, message: await readMessage(res, "Preparation failed.") };
    const body = await res.json();
    return {
      ok: true,
      applicationId: body?.data?.preparation?.applicationId,
      message: "Application is Ready to Apply.",
    };
  } catch {
    return { ok: false, message: "Preparation could not be completed." };
  }
}
