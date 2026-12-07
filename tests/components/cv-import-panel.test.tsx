// @vitest-environment jsdom
import { describe, expect, it, vi, beforeEach } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import "@testing-library/jest-dom/vitest";

import type { CvImportDto } from "@/features/cv-management/import/serialize";

vi.mock("@/lib/feedback/toast", () => ({ toast: { success: vi.fn(), error: vi.fn() } }));
// The panel refreshes the page after building the Master CV; no app router here.
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: vi.fn(), push: vi.fn(), replace: vi.fn() }) }));

const api = vi.hoisted(() => ({
  uploadCvWithProgress: vi.fn(),
  retryCvImportRequest: vi.fn(),
  fetchCvImportText: vi.fn(),
}));

// Only the network boundary is replaced; the panel and row components are real.
vi.mock("@/features/cv-management/import/client-api", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/features/cv-management/import/client-api")>();
  return { ...actual, ...api };
});

import { CvImportPanel } from "@/features/cv-management/import/cv-import-panel";

function dto(overrides: Partial<CvImportDto> = {}): CvImportDto {
  return {
    id: "imp_1",
    filename: "cv.pdf",
    mimeType: "application/pdf",
    sizeBytes: 2048,
    status: "EXTRACTED",
    pageCount: 2,
    parser: "pdf-parse@2",
    characterCount: 500,
    wordCount: 71,
    warnings: [],
    extractedAt: "2026-01-01T00:00:00.000Z",
    errorCode: null,
    errorMessage: null,
    attemptCount: 1,
    retryable: false,
    ocrRequired: false,
    createdAt: "2026-01-01T00:00:00.000Z",
    updatedAt: "2026-01-01T00:00:00.000Z",
    ...overrides,
  };
}

const MAX = 10 * 1024 * 1024;

beforeEach(() => {
  vi.clearAllMocks();
});

describe("CvImportPanel", () => {
  it("shows an empty state and the size limit", () => {
    render(<CvImportPanel initialImports={[]} maxUploadBytes={MAX} />);
    expect(screen.getByText("No documents imported yet.")).toBeInTheDocument();
    expect(screen.getByText(/up to 10 MB/)).toBeInTheDocument();
    expect(screen.getByText(/Master CV is not changed/)).toBeInTheDocument();
  });

  it("notifies OCR-required documents and offers no text or retry", () => {
    render(
      <CvImportPanel
        initialImports={[
          dto({
            status: "OCR_REQUIRED",
            ocrRequired: true,
            errorMessage: "This PDF appears to be a scanned image with no text layer.",
          }),
        ]}
        maxUploadBytes={MAX}
      />
    );
    expect(screen.getByText("OCR required")).toBeInTheDocument();
    expect(screen.getByText(/scanned image/)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /view text/i })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /retry/i })).not.toBeInTheDocument();
  });

  it("shows failures and only offers retry when it is safe", async () => {
    const user = userEvent.setup();
    api.retryCvImportRequest.mockResolvedValue({
      success: true,
      data: { import: dto({ status: "EXTRACTED" }), outcome: "reprocessed" },
    });
    render(
      <CvImportPanel
        initialImports={[
          dto({ status: "FAILED", retryable: true, errorMessage: "The document could not be read. You can retry." }),
        ]}
        maxUploadBytes={MAX}
      />
    );
    expect(screen.getByText("Extraction failed")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: /retry/i }));
    await waitFor(() => expect(screen.getByText("Text extracted")).toBeInTheDocument());
    expect(api.retryCvImportRequest).toHaveBeenCalledWith("imp_1");
  });

  it("loads and toggles the extracted text for inspection", async () => {
    const user = userEvent.setup();
    api.fetchCvImportText.mockResolvedValue({ success: true, data: { text: "Jane Q. Example\nSenior Engineer" } });
    render(<CvImportPanel initialImports={[dto()]} maxUploadBytes={MAX} />);

    await user.click(screen.getByRole("button", { name: /view text/i }));
    expect(await screen.findByLabelText("Extracted text of cv.pdf")).toHaveTextContent("Senior Engineer");
    await user.click(screen.getByRole("button", { name: /hide text/i }));
    expect(screen.queryByLabelText("Extracted text of cv.pdf")).not.toBeInTheDocument();
  });

  it("uploads a selected file, reports progress and lists the result", async () => {
    const user = userEvent.setup();
    api.uploadCvWithProgress.mockImplementation(async (_file: File, onProgress: (n: number) => void) => {
      onProgress(100);
      return { success: true, data: { import: dto({ id: "imp_2", filename: "new.pdf" }), deduplicated: false } };
    });
    render(<CvImportPanel initialImports={[]} maxUploadBytes={MAX} />);

    const input = screen.getByLabelText("Select a PDF or DOCX CV");
    await user.upload(input, new File(["%PDF-1.4"], "new.pdf", { type: "application/pdf" }));

    expect(await screen.findByText("new.pdf")).toBeInTheDocument();
    expect(api.uploadCvWithProgress).toHaveBeenCalledTimes(1);
  });

  it("rejects an oversized file before uploading and shows the server error message otherwise", async () => {
    const user = userEvent.setup();
    render(<CvImportPanel initialImports={[]} maxUploadBytes={1024} />);
    const input = screen.getByLabelText("Select a PDF or DOCX CV");

    await user.upload(input, new File([new Uint8Array(4096)], "big.pdf", { type: "application/pdf" }));
    expect(await screen.findByText(/limit is 0 MB|too large/i)).toBeInTheDocument();
    expect(api.uploadCvWithProgress).not.toHaveBeenCalled();

    api.uploadCvWithProgress.mockResolvedValue({
      success: false,
      error: { code: "VALIDATION_ERROR", message: "Unsupported file type. Upload a PDF (.pdf) or Word (.docx) file." },
    });
    await user.upload(input, new File(["x"], "a.pdf", { type: "application/pdf" }));
    expect(await screen.findByText(/Unsupported file type/)).toBeInTheDocument();
  });
});
