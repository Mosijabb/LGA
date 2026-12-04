import { describe, expect, it } from "vitest";

import { AppError } from "@/lib/errors/app-error";
import {
  detectKindFromBytes,
  sanitizeFilename,
  validateCvFile,
} from "@/features/cv-management/import/validate-file";

import { buildZip, fixture } from "./helpers";

const MAX = 10 * 1024 * 1024;
const PDF_MIME = "application/pdf";
const DOCX_MIME = "application/vnd.openxmlformats-officedocument.wordprocessingml.document";

function reject(fn: () => unknown): AppError {
  try {
    fn();
  } catch (error) {
    expect(error).toBeInstanceOf(AppError);
    return error as AppError;
  }
  throw new Error("expected validation to throw");
}

function validate(filename: string, declared: string, bytes: Buffer, maxBytes = MAX) {
  return validateCvFile({ filename, declaredMimeType: declared, bytes, maxBytes });
}

describe("validateCvFile", () => {
  it("accepts a valid PDF (#1)", () => {
    const bytes = fixture("multipage.pdf");
    const result = validate("cv.pdf", PDF_MIME, bytes);
    expect(result.kind).toBe("pdf");
    expect(result.mimeType).toBe(PDF_MIME);
    expect(result.sizeBytes).toBe(bytes.length);
    expect(result.sha256).toMatch(/^[0-9a-f]{64}$/);
  });

  it("accepts a valid DOCX (#2)", () => {
    const result = validate("cv.docx", DOCX_MIME, fixture("cv.docx"));
    expect(result.kind).toBe("docx");
    expect(result.mimeType).toBe(DOCX_MIME);
  });

  it("accepts a generic or missing browser MIME type but stores the detected one", () => {
    const pdf = fixture("multipage.pdf");
    expect(validate("cv.pdf", "application/octet-stream", pdf).mimeType).toBe(PDF_MIME);
    expect(validate("CV.PDF", "", pdf).kind).toBe("pdf");
  });

  it("rejects unsupported formats with a clear message (#3)", () => {
    for (const name of ["cv.txt", "cv.md", "cv.exe", "cv.html", "noextension"]) {
      const error = reject(() => validate(name, "text/plain", Buffer.from("hello")));
      expect(error.code).toBe("VALIDATION_ERROR");
      expect(error.message).toMatch(/Unsupported file type/);
    }
  });

  it("rejects legacy .doc files explicitly", () => {
    const error = reject(() => validate("old.doc", "application/msword", Buffer.from("x")));
    expect(error.message).toMatch(/\.doc files are not supported/);
  });

  it("rejects files over the size limit with 413 (#4)", () => {
    const bytes = fixture("multipage.pdf");
    const error = reject(() => validate("cv.pdf", PDF_MIME, bytes, bytes.length - 1));
    expect(error.code).toBe("PAYLOAD_TOO_LARGE");
    expect(error.status).toBe(413);
  });

  it("rejects empty files", () => {
    expect(reject(() => validate("cv.pdf", PDF_MIME, Buffer.alloc(0))).code).toBe("VALIDATION_ERROR");
  });

  it("rejects MIME/signature mismatches (#5)", () => {
    const mismatch = /does not match its extension/;
    // Extension says PDF, content is a DOCX.
    expect(reject(() => validate("cv.pdf", PDF_MIME, fixture("cv.docx"))).message).toMatch(mismatch);
    // Extension says DOCX, content is a PDF.
    expect(reject(() => validate("cv.docx", DOCX_MIME, fixture("multipage.pdf"))).message).toMatch(mismatch);
    // Right extension, plain text masquerading as a PDF.
    expect(reject(() => validate("cv.pdf", PDF_MIME, Buffer.from("just plain text"))).message).toMatch(mismatch);
    // Declared browser type contradicts the real content.
    expect(reject(() => validate("cv.pdf", DOCX_MIME, fixture("multipage.pdf"))).message).toMatch(
      /declared file type/
    );
  });

  it("rejects a generic ZIP renamed to .docx", () => {
    const zip = buildZip([{ name: "hello.txt", data: Buffer.from("hi") }]);
    expect(reject(() => validate("cv.docx", DOCX_MIME, zip)).code).toBe("VALIDATION_ERROR");
  });

  it("rejects a DOCX whose declared uncompressed size is unsafe (zip bomb)", () => {
    const bomb = buildZip([
      { name: "[Content_Types].xml", data: Buffer.from("<x/>") },
      { name: "word/document.xml", data: Buffer.from("<x/>"), declaredSize: 900 * 1024 * 1024 },
    ]);
    expect(reject(() => validate("cv.docx", DOCX_MIME, bomb)).message).toMatch(/unsafe size/);
  });
});

describe("sanitizeFilename", () => {
  it("strips directories and traversal so names cannot act as paths", () => {
    expect(sanitizeFilename("../../etc/passwd.pdf")).toBe("passwd.pdf");
    expect(sanitizeFilename("C:\\Users\\me\\cv.pdf")).toBe("cv.pdf");
    expect(sanitizeFilename("..")).toBe("document");
    expect(sanitizeFilename("   ")).toBe("document");
  });

  it("removes control characters and bounds the length", () => {
    expect(sanitizeFilename("cv\u0000\u0007.pdf")).toBe("cv.pdf");
    expect(sanitizeFilename(`${"a".repeat(400)}.pdf`).length).toBeLessThanOrEqual(255);
  });
});

describe("detectKindFromBytes", () => {
  it("identifies real documents and ignores everything else", () => {
    expect(detectKindFromBytes(fixture("multipage.pdf"))).toBe("pdf");
    expect(detectKindFromBytes(fixture("cv.docx"))).toBe("docx");
    expect(detectKindFromBytes(Buffer.from("MZ\u0090\u0000"))).toBeNull();
    expect(detectKindFromBytes(Buffer.alloc(0))).toBeNull();
  });
});
