// ---------------------------------------------------------------------------
// Browser-side helpers for the CV import API (no secrets, no server imports)
// ---------------------------------------------------------------------------
import type { CvImportDto } from "./serialize";

export interface ApiEnvelope<T> {
  success: boolean;
  data?: T;
  error?: { code: string; message: string };
}

export function parseEnvelope<T>(raw: string): ApiEnvelope<T> | null {
  try {
    return JSON.parse(raw) as ApiEnvelope<T>;
  } catch {
    return null;
  }
}

/** POST a file with upload progress (fetch cannot report upload progress). */
export function uploadCvWithProgress(
  file: File,
  onProgress: (percent: number) => void
): Promise<ApiEnvelope<{ import: CvImportDto; deduplicated: boolean }> | null> {
  return new Promise((resolve) => {
    const xhr = new XMLHttpRequest();
    xhr.open("POST", "/api/cv/import");
    xhr.upload.onprogress = (event) => {
      if (event.lengthComputable) onProgress(Math.round((event.loaded / event.total) * 100));
    };
    xhr.onload = () => resolve(parseEnvelope(xhr.responseText));
    xhr.onerror = () => resolve(null);
    const form = new FormData();
    form.append("file", file);
    xhr.send(form);
  });
}

export async function retryCvImportRequest(
  id: string
): Promise<ApiEnvelope<{ import: CvImportDto; outcome: string }> | null> {
  try {
    const res = await fetch(`/api/cv/import/${encodeURIComponent(id)}/retry`, { method: "POST" });
    return parseEnvelope(await res.text());
  } catch {
    return null;
  }
}

export async function fetchCvImportText(id: string): Promise<ApiEnvelope<{ text: string }> | null> {
  try {
    const res = await fetch(`/api/cv/import/${encodeURIComponent(id)}/text`);
    return parseEnvelope(await res.text());
  } catch {
    return null;
  }
}

export function formatFileSize(bytes: number): string {
  return bytes >= 1024 * 1024
    ? `${(bytes / (1024 * 1024)).toFixed(1)} MB`
    : `${Math.max(1, Math.round(bytes / 1024))} KB`;
}
