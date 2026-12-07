// Pure (non-IO) job identity helpers shared by discovery and tests.
import { createHash } from "node:crypto";
import type { NormalizedJob } from "./connectors";

export function canonicalJobKey(job: Pick<NormalizedJob, "sourceUrl" | "title" | "company" | "location">): string {
  const url = job.sourceUrl?.trim();
  if (url) return normalizeUrl(url);
  const basis = `${job.title.toLowerCase()}|${job.company.toLowerCase()}|${job.location ?? ""}`;
  return `content:${createHash("sha256").update(basis).digest("hex")}`;
}

export function normalizeUrl(raw: string): string {
  try {
    const u = new URL(raw);
    u.hash = "";
    if (u.pathname.length > 1) u.pathname = u.pathname.replace(/\/+$/, "");
    u.hostname = u.hostname.toLowerCase();
    return u.toString();
  } catch {
    return raw.trim();
  }
}
