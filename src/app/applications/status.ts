// ---------------------------------------------------------------------------
// Application pipeline statuses (shared by server and client code).
// ---------------------------------------------------------------------------
// Kept in a plain module without "use client" so server components (e.g. the
// dashboard) can import it. Importing a value from a client module on the server
// does not yield the real value.
export const APPLICATION_STATUSES = [
  { id: "DISCOVERED", label: "Discovered" },
  { id: "ASSESSED", label: "Assessed" },
  { id: "READY_TO_APPLY", label: "Ready to Apply" },
  { id: "APPLIED", label: "Applied" },
  { id: "ASSESSMENT", label: "Assessment" },
  { id: "INTERVIEW", label: "Interview" },
  { id: "OFFER", label: "Offer" },
  { id: "REJECTED", label: "Rejected" },
  { id: "WITHDRAWN", label: "Withdrawn" },
  { id: "ARCHIVED", label: "Archived" },
] as const;

export function statusLabel(status: string): string {
  return APPLICATION_STATUSES.find((s) => s.id === status)?.label ?? status;
}
