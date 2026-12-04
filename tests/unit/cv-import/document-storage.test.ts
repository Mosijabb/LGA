import { mkdtemp, readdir, rm } from "node:fs/promises";
import os from "node:os";
import path from "node:path";

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

// `server-only` throws outside a React Server Component; stub it for this
// server-side unit test.
vi.mock("server-only", () => ({}));

import { resetAppEnvCacheForTests } from "@/lib/env/app";
import {
  FilesystemDocumentStorage,
  STORAGE_NOT_CONFIGURED_MESSAGE,
  assertSafeStorageKey,
  getDocumentStorage,
} from "@/lib/storage/document-storage";

let root: string;

beforeEach(async () => {
  root = await mkdtemp(path.join(os.tmpdir(), "lga-storage-"));
  resetAppEnvCacheForTests();
});

afterEach(async () => {
  await rm(root, { recursive: true, force: true });
  vi.unstubAllEnvs();
  resetAppEnvCacheForTests();
});

describe("assertSafeStorageKey", () => {
  it("accepts server-generated keys", () => {
    expect(() => assertSafeStorageKey("cv-imports/ws_1/0b6e2f0c-1111-4222-8333-444455556666.pdf")).not.toThrow();
  });

  it("rejects traversal, absolute paths and odd characters", () => {
    for (const key of ["../etc/passwd", "a/../b", "/abs/path", "a//b", "a/", "a b", "a\\b", "", "a\u0000b", "~/x"]) {
      expect(() => assertSafeStorageKey(key), key).toThrow();
    }
  });
});

describe("FilesystemDocumentStorage", () => {
  it("round-trips bytes and reports non-durable", async () => {
    const storage = new FilesystemDocumentStorage(root);
    expect(storage.durable).toBe(false);
    const bytes = Buffer.from("%PDF-1.4 hello");
    await storage.put("cv-imports/ws/a.pdf", bytes, { contentType: "application/pdf" });
    expect((await storage.get("cv-imports/ws/a.pdf"))?.equals(bytes)).toBe(true);
  });

  it("returns null for a missing object and tolerates deleting it", async () => {
    const storage = new FilesystemDocumentStorage(root);
    expect(await storage.get("cv-imports/ws/missing.pdf")).toBeNull();
    await expect(storage.delete("cv-imports/ws/missing.pdf")).resolves.toBeUndefined();
  });

  it("never overwrites an existing object", async () => {
    const storage = new FilesystemDocumentStorage(root);
    await storage.put("k/a.pdf", Buffer.from("one"), { contentType: "application/pdf" });
    await expect(storage.put("k/a.pdf", Buffer.from("two"), { contentType: "application/pdf" })).rejects.toThrow();
    expect((await storage.get("k/a.pdf"))?.toString()).toBe("one");
  });

  it("refuses path traversal and writes nothing outside the root", async () => {
    const storage = new FilesystemDocumentStorage(root);
    await expect(storage.put("../escape.pdf", Buffer.from("x"), { contentType: "application/pdf" })).rejects.toThrow();
    await expect(storage.get("../../etc/passwd")).rejects.toThrow();
    expect(await readdir(path.dirname(root)).then((names) => names.includes("escape.pdf"))).toBe(false);
  });

  it("deletes objects", async () => {
    const storage = new FilesystemDocumentStorage(root);
    await storage.put("k/b.pdf", Buffer.from("x"), { contentType: "application/pdf" });
    await storage.delete("k/b.pdf");
    expect(await storage.get("k/b.pdf")).toBeNull();
  });
});

describe("getDocumentStorage (deployment safety)", () => {
  it("uses the durable blob driver when a token is configured", () => {
    vi.stubEnv("BLOB_READ_WRITE_TOKEN", "vercel_blob_rw_test_token");
    vi.stubEnv("LGA_STORAGE_DRIVER", "");
    const storage = getDocumentStorage();
    expect(storage.driver).toBe("blob");
    expect(storage.durable).toBe(true);
  });

  it("falls back to local disk only outside production", () => {
    vi.stubEnv("BLOB_READ_WRITE_TOKEN", "");
    vi.stubEnv("LGA_STORAGE_DRIVER", "");
    vi.stubEnv("VERCEL", "");
    vi.stubEnv("NODE_ENV", "development");
    const storage = getDocumentStorage();
    expect(storage.driver).toBe("fs");
    expect(storage.durable).toBe(false);
  });

  it("fails closed in production instead of using ephemeral storage", () => {
    vi.stubEnv("BLOB_READ_WRITE_TOKEN", "");
    vi.stubEnv("LGA_STORAGE_DRIVER", "");
    vi.stubEnv("NODE_ENV", "production");
    expect(() => getDocumentStorage()).toThrow(/not configured/);
  });

  it("uses local disk when explicitly selected, even under `next start` (self-hosted)", () => {
    vi.stubEnv("BLOB_READ_WRITE_TOKEN", "");
    vi.stubEnv("LGA_STORAGE_DRIVER", "fs");
    vi.stubEnv("VERCEL", "");
    vi.stubEnv("NODE_ENV", "production");
    const storage = getDocumentStorage();
    expect(storage.driver).toBe("fs");
    expect(storage.durable).toBe(false);
  });

  it("refuses the filesystem driver on Vercel even when requested", () => {
    vi.stubEnv("LGA_STORAGE_DRIVER", "fs");
    vi.stubEnv("VERCEL", "1");
    expect(() => getDocumentStorage()).toThrow(/not configured/);
  });

  it("fails closed when blob is requested without a token", () => {
    vi.stubEnv("LGA_STORAGE_DRIVER", "blob");
    vi.stubEnv("BLOB_READ_WRITE_TOKEN", "");
    expect(() => getDocumentStorage()).toThrow(/not configured/);
  });

  it("tells the operator which setting to change, without exposing internals", () => {
    vi.stubEnv("LGA_STORAGE_DRIVER", "blob");
    vi.stubEnv("BLOB_READ_WRITE_TOKEN", "");
    let message = "";
    try {
      getDocumentStorage();
    } catch (error) {
      message = error instanceof Error ? error.message : String(error);
    }
    expect(message).toBe(STORAGE_NOT_CONFIGURED_MESSAGE);
    expect(message).toContain("BLOB_READ_WRITE_TOKEN");
    expect(message).toContain("LGA_STORAGE_DRIVER=fs");
    expect(message).not.toMatch(/\/|\\|stack|token=/i);
  });
});
