// Shared view types and small helpers for the settings screens.
export type RemotePreference = "REMOTE" | "HYBRID" | "ON_SITE" | "ANY";

export interface WorkspaceSettingsView {
  minFitScore: number;
  keywords: string[];
  locations: string[];
  remotePreference: RemotePreference;
  employmentTypes: string[];
}

export interface ConnectionView {
  id: string;
  providerType: string;
  name: string;
  endpoint: string | null;
  config: Record<string, unknown>;
  enabled: boolean;
  requestLimit: number;
  hasSecret: boolean;
  maskedHint: string | null;
  lastSyncStatus: string | null;
  lastError: string | null;
  lastSyncAt: string | null;
}

export interface ProviderView {
  providerType: string;
  label: string;
  description: string;
  implemented: boolean;
  requiresCredential: boolean;
  configField: { key: string; label: string; placeholder: string; optional?: boolean; asEndpoint?: boolean } | null;
  /** Label for the secret input when `requiresCredential`. */
  credentialLabel: string | null;
}

export function defaultSettings(): WorkspaceSettingsView {
  return { minFitScore: 60, keywords: [], locations: [], remotePreference: "ANY", employmentTypes: [] };
}

export function splitList(value: string): string[] {
  return value
    .split(",")
    .map((v) => v.trim())
    .filter((v, i, arr) => v.length > 0 && arr.indexOf(v) === i);
}

/** Read the safe error message from an API envelope, falling back when absent. */
export async function readError(res: Response, fallback: string): Promise<string> {
  const body = await res.json().catch(() => null);
  const message = body?.error?.message;
  return typeof message === "string" ? message : fallback;
}
