// @vitest-environment jsdom
import { describe, expect, it, vi } from "vitest";
import { render, screen, within } from "@testing-library/react";
import "@testing-library/jest-dom/vitest";

vi.mock("@/lib/feedback/toast", () => ({ toast: { success: vi.fn(), error: vi.fn() } }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: vi.fn(), push: vi.fn(), replace: vi.fn() }) }));

import {
  ApplicationDetailClient,
  type ApplicationDetailView,
} from "@/app/(app)/applications/[id]/application-detail-client";

function view(documents: ApplicationDetailView["documents"]): ApplicationDetailView {
  return {
    id: "app_1",
    status: "READY_TO_APPLY",
    note: null,
    sourceUrl: null,
    appliedAt: null,
    job: { id: "job_1", title: "Scientist", company: "Acme", location: null, description: "" },
    assessment: null,
    events: [],
    documents,
  };
}

const base = {
  version: 1,
  versionCount: 1,
  title: "t",
  content: "Dear Hiring Manager,",
  updatedAt: "2026-12-07T10:00:00.000Z",
};

describe("application documents", () => {
  it("offers PDF and Markdown downloads and shows passing checks", () => {
    render(
      <ApplicationDetailClient
        initial={view([{ ...base, id: "doc_1", kind: "TAILORED_CV", checks: { ok: true, errors: [], warnings: [] } }])}
      />
    );
    expect(screen.getByRole("link", { name: "PDF" })).toHaveAttribute(
      "href",
      "/api/applications/app_1/documents/doc_1/download?format=pdf"
    );
    expect(screen.getByRole("link", { name: "Markdown" })).toHaveAttribute(
      "href",
      "/api/applications/app_1/documents/doc_1/download"
    );
    expect(screen.getByText("Checks passed")).toBeInTheDocument();
    expect(screen.queryByRole("list", { name: "Document checks" })).not.toBeInTheDocument();
  });

  it("lists failed checks and warnings", () => {
    render(
      <ApplicationDetailClient
        initial={view([
          {
            ...base,
            id: "doc_2",
            kind: "COVER_LETTER",
            checks: {
              ok: false,
              errors: ['Prohibited phrase: "ideal candidate"', "Year not in your Master CV: 1999"],
              warnings: ["The cover letter has 450 words; keep it under 400 so it fits on one page."],
            },
          },
        ])}
      />
    );
    expect(screen.getByText("2 checks failed")).toBeInTheDocument();
    const list = screen.getByRole("list", { name: "Document checks" });
    expect(within(list).getAllByRole("listitem")).toHaveLength(3);
    expect(within(list).getByText('Prohibited phrase: "ideal candidate"')).toBeInTheDocument();
  });

  it("shows warnings-only documents as needing review", () => {
    render(
      <ApplicationDetailClient
        initial={view([
          { ...base, id: "doc_3", kind: "TAILORED_CV", checks: { ok: true, errors: [], warnings: ["No Master CV to check facts against."] } },
        ])}
      />
    );
    expect(screen.getByText("1 to review")).toBeInTheDocument();
  });
});
