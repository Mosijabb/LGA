import { describe, expect, it, vi, beforeEach, afterEach } from "vitest";

vi.mock("@/lib/db/prisma", () => ({
  prisma: {
    jobListing: {
      findMany: vi.fn(),
      findFirst: vi.fn(),
      create: vi.fn(),
      update: vi.fn(),
      delete: vi.fn(),
      count: vi.fn(),
    },
  },
}));

import { prisma } from "@/lib/db/prisma";
import type { CreateJobListingInput } from "@/lib/db/repositories/job-listing";
import {
  createJobListing,
  getJobListing,
  listJobListings,
  updateJobListing,
  deleteJobListing,
  upsertJobListing,
} from "@/lib/db/repositories/job-listing";

const workspaceId = "ws_123";
const sourceId = "src_456";
const listingId = "job_789";
const jl = prisma.jobListing;

function resetAll() {
  vi.resetAllMocks();
}

describe("JobListing repository", () => {
  beforeEach(() => resetAll());
  afterEach(() => vi.restoreAllMocks());

  it("lists job listings with pagination", async () => {
    const rows = [{ id: listingId, workspaceId, title: "Engineer" }];
    jl.findMany.mockResolvedValue(rows);
    jl.count.mockResolvedValue(1);

    const result = await listJobListings({ workspaceId, limit: 10, offset: 0 });

    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.data.listings).toEqual(rows);
      expect(result.data.total).toBe(1);
    }
    expect(jl.findMany).toHaveBeenCalledWith({
      where: { workspaceId },
      orderBy: { lastSeenAt: "desc" },
      take: 10,
      skip: 0,
    });
  });

  it("gets a single job listing", async () => {
    const row = { id: listingId, workspaceId, title: "Engineer" };
    jl.findFirst.mockResolvedValue(row);

    const result = await getJobListing(workspaceId, listingId);

    expect(result.ok).toBe(true);
    if (result.ok) expect(result.data).toEqual(row);
  });

  it("creates a job listing", async () => {
    const input = {
      workspaceId,
      sourceId,
      sourceUrl: "https://example.com/jobs/1",
      title: "Engineer",
      company: "Acme",
      contentHash: "hash123",
    };
    const created = { id: listingId, ...input };
    jl.create.mockResolvedValue(created);

    const result = await createJobListing(input satisfies CreateJobListingInput);

    expect(result.ok).toBe(true);
    expect(jl.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          workspaceId,
          sourceId,
          sourceUrl: input.sourceUrl,
          title: input.title,
          company: input.company,
          contentHash: input.contentHash,
        }),
      })
    );
  });

  it("upserts a new job listing", async () => {
    jl.findFirst.mockResolvedValue(null);
    const created = { id: listingId, workspaceId, sourceId, title: "Engineer" };
    jl.create.mockResolvedValue(created);

    const result = await upsertJobListing(workspaceId, sourceId, {
      sourceId,
      sourceUrl: "https://example.com/jobs/1",
      title: "Engineer",
      company: "Acme",
      externalId: "ext_1",
      contentHash: "hash123",
    });

    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.data.created).toBe(true);
      expect(result.data.listing).toEqual(created);
    }
    expect(jl.create).toHaveBeenCalled();
  });

  it("upserts an existing job listing (dedup)", async () => {
    const existing = { id: listingId, workspaceId, sourceId, title: "Old" };
    jl.findFirst.mockResolvedValue(existing);
    const updated = { id: listingId, ...existing, title: "New Title" };
    jl.update.mockResolvedValue(updated);

    const result = await upsertJobListing(workspaceId, sourceId, {
      sourceId,
      sourceUrl: "https://example.com/jobs/1",
      title: "New Title",
      company: "Acme",
      externalId: "ext_1",
      contentHash: "hash123",
    });

    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.data.created).toBe(false);
    }
    expect(jl.update).toHaveBeenCalled();
    expect(jl.create).not.toHaveBeenCalled();
  });

  it("links a posting first seen on another source instead of duplicating it", async () => {
    const other = { id: listingId, workspaceId, sourceId: "src_other", title: "Adhesive Chemist" };
    jl.findFirst.mockResolvedValueOnce(null).mockResolvedValueOnce(other);
    jl.update.mockResolvedValue(other);

    const result = await upsertJobListing(workspaceId, sourceId, {
      sourceId,
      sourceUrl: "https://b.example/1",
      title: "Adhesive Chemist",
      company: "Sylvan Bond",
      externalId: "ext_b",
      contentHash: "fingerprint",
    });

    expect(result.ok && result.data.created).toBe(false);
    expect(jl.findFirst).toHaveBeenLastCalledWith({
      where: { workspaceId, contentHash: "fingerprint", sourceId: { not: sourceId } },
      orderBy: { firstSeenAt: "asc" },
    });
    // The first source's data is kept; only lastSeenAt moves.
    expect(jl.update).toHaveBeenCalledWith({ where: { id: listingId }, data: { lastSeenAt: expect.any(Date) } });
    expect(jl.create).not.toHaveBeenCalled();
  });

  it("re-ingesting a posting without an external id is a no-op, not a new row", async () => {
    const existing = { id: listingId, workspaceId, sourceId, title: "Postdoc" };
    jl.findFirst.mockResolvedValue(existing);
    jl.update.mockResolvedValue(existing);

    const result = await upsertJobListing(workspaceId, sourceId, {
      sourceId,
      sourceUrl: "https://feed.example/1",
      title: "Postdoc",
      company: "Lab",
      externalId: null,
      contentHash: "fingerprint",
    });

    expect(result.ok && result.data.created).toBe(false);
    expect(jl.findFirst).toHaveBeenCalledTimes(1);
    expect(jl.findFirst).toHaveBeenCalledWith({ where: { workspaceId, contentHash: "fingerprint" }, orderBy: { firstSeenAt: "asc" } });
    expect(jl.create).not.toHaveBeenCalled();
  });

  it("refreshes the stored fingerprint when it updates a listing by external id", async () => {
    jl.findFirst.mockResolvedValue({ id: listingId, workspaceId, sourceId });
    jl.update.mockResolvedValue({ id: listingId });

    await upsertJobListing(workspaceId, sourceId, {
      sourceId,
      sourceUrl: "https://example.com/jobs/1",
      title: "Engineer",
      company: "Acme",
      externalId: "ext_1",
      contentHash: "new-fingerprint",
    });

    expect(jl.update).toHaveBeenCalledWith(
      expect.objectContaining({ data: expect.objectContaining({ contentHash: "new-fingerprint" }) })
    );
  });

  it("updates a job listing and refreshes lastSeenAt", async () => {
    jl.update.mockResolvedValue({ id: listingId });

    const result = await updateJobListing(workspaceId, listingId, {
      title: "Updated",
    });

    expect(result.ok).toBe(true);
    expect(jl.update).toHaveBeenCalledWith({
      where: { workspaceId, id: listingId },
      data: expect.objectContaining({
        title: "Updated",
        lastSeenAt: expect.any(Date),
      }),
    });
  });

  it("deletes a job listing", async () => {
    jl.delete.mockResolvedValue({ id: listingId });

    const result = await deleteJobListing(workspaceId, listingId);

    expect(result.ok).toBe(true);
    expect(jl.delete).toHaveBeenCalledWith({
      where: { workspaceId, id: listingId },
    });
  });
});