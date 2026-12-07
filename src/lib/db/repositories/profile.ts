// ---------------------------------------------------------------------------
// Profile (master CV) & CV version repository
// ---------------------------------------------------------------------------
// All access is workspace-scoped. The master CV is the canonical profile;
// generated versions never mutate it.
//
// Master CV persistence design (M2.1):
// - Incoming content is validated with `masterCvContentSchema` before any write.
// - The master row and its revision are written atomically in one transaction.
// - Every successful content change appends an immutable revision with a
//   concurrency-safe version number (the master row is locked for the duration
//   of the transaction, serializing concurrent writers).
// - Revisions are append-only: there is no update or delete path in this
//   repository, so historical content cannot be altered through normal
//   application operations.
// - No hard deletion is exposed. Archival is a later milestone.
//
// Legacy data compatibility: existing stored content (and `computeCompleteness`
// / the matching mappers) used the keys `experience` and `publications`, while
// `masterCvContentSchema` names the same concepts `employment` and `research`.
// Both spellings are accepted on input and both are retained on read so no
// existing information is dropped or transformed out from under readers.
import "server-only";

import { prisma } from "@/lib/db/prisma";
import { toDbError } from "@/lib/db/errors";
import { dbCall } from "@/lib/db/repositories/base";
import type { DbResult } from "@/lib/db/errors";
import { appErrors } from "@/lib/errors/app-error";
import { masterCvContentSchema, type MasterCvContent } from "@/features/cv-management/schemas";
import type { Prisma } from "@prisma/client";
import type { CvStatus, MasterCv, MasterCvRevision } from "@prisma/client";

export interface SaveMasterCvInput {
  workspaceId: string;
  content: Record<string, unknown>;
  careerObjective?: string | null;
  preferences?: Record<string, unknown>;
  uploadedByUserId?: string | null;
  note?: string;
  actorUserId?: string | null;
}

// ---------------------------------------------------------------------------
// Content normalization & validation
// ---------------------------------------------------------------------------

/** Array sections that the content schema requires (missing -> empty on input). */
const REQUIRED_SECTIONS = [
  "education",
  "employment",
  "skills",
  "research",
  "certifications",
  "languages",
  "projects",
] as const;

function isRecordArray(value: unknown): value is Record<string, unknown>[] {
  return Array.isArray(value) && value.every((item) => typeof item === "object" && item !== null && !Array.isArray(item));
}

function isStringArray(value: unknown): value is string[] {
  return Array.isArray(value) && value.every((item) => typeof item === "string");
}

/**
 * Validate raw candidate content against `masterCvContentSchema`.
 *
 * Accepts the canonical key set plus the legacy `experience` / `publications`
 * spellings. Unknown keys are carried forward so candidate information is never
 * silently discarded. Returns a discriminated result so callers can surface
 * structured field-level validation errors.
 */
export function parseMasterCvContent(
  raw: unknown,
  options: { legacyRead?: boolean } = {}
):
  | { ok: true; data: MasterCvContent; normalized: Record<string, unknown> }
  | { ok: false; error: unknown } {
  const { legacyRead = false } = options;
  const source = asRecord(raw);
  const input: Record<string, unknown> = { ...source };

  // Map legacy spellings onto the canonical names so stored data written by
  // earlier versions validates unchanged. The mapping is type-aware: it is only
  // applied when the legacy value has the shape the canonical section expects.
  // Legacy values that don't fit are left in place under their original key so
  // no information is transformed or dropped (e.g. legacy string `publications`,
  // which predates the object-shaped `research` entries).
  if (input.employment === undefined && isStringArray(input.experience) === false && isRecordArray(input.experience)) {
    input.employment = input.experience;
  }
  if (input.research === undefined && isRecordArray(input.publications)) {
    input.research = input.publications;
  }

  // When reading legacy stored content, default the schema's array sections to
  // empty when absent (a compatibility shim that supplies an empty value rather
  // than dropping present information). On incoming content we do NOT default:
  // the caller must send the full snapshot so a partial update cannot silently
  // clear sections. Explicit values (and invalid values) validate strictly.
  if (legacyRead) {
    for (const section of REQUIRED_SECTIONS) {
      if (input[section] === undefined) input[section] = [];
    }
  }

  const parsed = masterCvContentSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error };

  const content = parsed.data;
  const normalized: Record<string, unknown> = { ...content };

  // Carry forward keys the schema does not model so unknown data is preserved.
  for (const [key, value] of Object.entries(source)) {
    if (!(key in content)) normalized[key] = value;
  }
  // When only the legacy spelling was supplied, also expose the canonical key
  // so the stored snapshot satisfies the new contract.
  if (source.employment === undefined && source.experience !== undefined) {
    normalized.employment = content.employment ?? source.experience;
  }
  if (source.research === undefined && source.publications !== undefined) {
    normalized.research = content.research ?? source.publications;
  }

  return { ok: true, data: content, normalized };
}

function asRecord(value: unknown): Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {};
}

/** Build a structured VALIDATION_ERROR from a Zod failure. */
function contentValidationError(error: unknown, operation: string, workspaceId: string) {
  const issues =
    error && typeof error === "object" && "issues" in error
      ? (error as { issues: { path: (string | number)[]; message: string; code: string }[] }).issues.map(
          (i) => ({ path: i.path.map(String).join("."), message: i.message, code: i.code })
        )
      : undefined;
  return appErrors.validation("Invalid master CV content.", {
    operation,
    workspaceId,
    reason: "content_validation",
    issues,
  });
}

/** Build a NOT_FOUND result for a missing workspace master CV. */
function masterCvNotFound() {
  return appErrors.notFound("No master CV exists for this workspace.");
}

// ---------------------------------------------------------------------------
// Reads
// ---------------------------------------------------------------------------

/** Fetch the workspace's current master CV (or null when it does not exist). */
export async function getMasterCv(workspaceId: string): Promise<DbResult<MasterCv | null>> {
  return dbCall(
    () => prisma.masterCv.findFirst({ where: { workspaceId, isCurrent: true } }),
    { operation: "getMasterCv", workspaceId }
  );
}

/** Fetch a master CV row by id, scoped to a workspace. */
export async function getMasterCvById(
  workspaceId: string,
  masterCvId: string
): Promise<DbResult<MasterCv | null>> {
  return dbCall(
    () => prisma.masterCv.findFirst({ where: { id: masterCvId, workspaceId } }),
    { operation: "getMasterCvById", workspaceId, masterCvId }
  );
}

/**
 * Fetch and validate the current content of the workspace's master CV.
 * Returns `null` when no master CV exists.
 */
export async function getMasterCvContent(
  workspaceId: string
): Promise<
  DbResult<{ masterCv: MasterCv; content: MasterCvContent; normalized: Record<string, unknown> } | null>
> {
  return dbCall(async () => {
    const masterCv = await prisma.masterCv.findFirst({
      where: { workspaceId, isCurrent: true },
    });
    if (!masterCv) return null;

    const result = parseMasterCvContent(masterCv.contentJson, { legacyRead: true });
    if (!result.ok) {
      throw toDbError(
        Object.assign(new Error("Stored master CV content failed validation."), {
          validation: result.error,
        }),
        { operation: "getMasterCvContent", workspaceId }
      );
    }
    return { masterCv, content: result.data, normalized: result.normalized };
  }, { operation: "getMasterCvContent", workspaceId });
}

// ---------------------------------------------------------------------------
// Revisions
// ---------------------------------------------------------------------------

/** List a workspace's master CV revisions, newest version first. */
export async function listMasterCvRevisions(
  workspaceId: string,
  options: { limit?: number; beforeVersion?: number } = {}
): Promise<DbResult<MasterCvRevision[]>> {
  const { limit = 50, beforeVersion } = options;
  return dbCall(
    async () => {
      const masterCv = await prisma.masterCv.findFirst({
        where: { workspaceId, isCurrent: true },
        select: { id: true },
      });
      if (!masterCv) return [];

      return prisma.masterCvRevision.findMany({
        where: {
          masterCvId: masterCv.id,
          ...(beforeVersion !== undefined ? { version: { lt: beforeVersion } } : {}),
        },
        orderBy: { version: "desc" },
        take: limit,
      });
    },
    { operation: "listMasterCvRevisions", workspaceId }
  );
}

/** Fetch a single revision by id, scoped to a workspace through its master CV. */
export async function getMasterCvRevision(
  workspaceId: string,
  revisionId: string
): Promise<DbResult<MasterCvRevision | null>> {
  return dbCall(
    async () =>
      prisma.masterCvRevision.findFirst({
        where: { id: revisionId, masterCv: { workspaceId } },
      }),
    { operation: "getMasterCvRevision", workspaceId, revisionId }
  );
}
// ---------------------------------------------------------------------------
// Create / update
// ---------------------------------------------------------------------------

export interface CreateMasterCvInput {
  workspaceId: string;
  content: Record<string, unknown>;
  careerObjective?: string | null;
  preferences?: Record<string, unknown>;
  uploadedByUserId?: string | null;
  actorUserId?: string | null;
  note?: string;
}

/**
 * Create the workspace's master CV together with its initial revision (v1),
 * atomically. Fails if the workspace already has a master CV (unique
 * `workspaceId` -> P2002, surfaced as validation by `toDbError`).
 */
export async function createMasterCv(
  input: CreateMasterCvInput
): Promise<DbResult<MasterCv>> {
  const parsed = parseMasterCvContent(input.content);
  if (!parsed.ok) {
    return { ok: false, error: contentValidationError(parsed.error, "createMasterCv", input.workspaceId) };
  }

  const content = parsed.normalized;
  const completeness = computeCompleteness(content);
  const note = input.note ?? "Initial master CV";

  return dbCall(
    () =>
      prisma.$transaction(async (tx) => {
        const masterCv = await tx.masterCv.create({
          data: {
            workspaceId: input.workspaceId,
            isCurrent: true,
            contentJson: content as Prisma.InputJsonValue,
            careerObjective: input.careerObjective ?? null,
            preferencesJson: (input.preferences ?? {}) as object,
            completeness,
            uploadedByUserId: input.uploadedByUserId ?? input.actorUserId ?? null,
          },
        });
        await createRevisionTx(tx, masterCv.id, content, note, 1);
        return masterCv;
      }),
    { operation: "createMasterCv", workspaceId: input.workspaceId }
  );
}

export interface UpdateMasterCvInput {
  workspaceId: string;
  content?: Record<string, unknown>;
  careerObjective?: string | null;
  preferences?: Record<string, unknown>;
  note?: string;
  actorUserId?: string | null;
}

export interface UpdateMasterCvResult {
  masterCv: MasterCv;
  revision: MasterCvRevision | null;
  changed: boolean;
}
/**
 * Update the workspace's master CV, appending a revision only when the
 * normalized content actually changed. Atomic: the master update and the
 * revision insert commit or roll back together.
 *
 * The master row is locked for the duration of the transaction, which
 * serializes concurrent updates to the same master and keeps revision numbers
 * unique. A fresh read under the lock ensures a concurrent writer's changes are
 * never silently overwritten.
 */
export async function updateMasterCv(
  input: UpdateMasterCvInput
): Promise<DbResult<UpdateMasterCvResult>> {
  return dbCall(
    async () => {
      const existing = await prisma.masterCv.findFirst({
        where: { workspaceId: input.workspaceId, isCurrent: true },
      });
      if (!existing) {
        throw masterCvNotFound();
      }

      const base = parseMasterCvContent(existing.contentJson, { legacyRead: true });
      if (!base.ok) {
        throw contentValidationError(base.error, "updateMasterCv", input.workspaceId);
      }
      const currentContent = base.normalized;

      let nextContent = currentContent;
      if (input.content !== undefined) {
        const parsed = parseMasterCvContent(input.content);
        if (!parsed.ok) {
          throw contentValidationError(parsed.error, "updateMasterCv", input.workspaceId);
        }
        nextContent = parsed.normalized;
      }

      const contentProvided = input.content !== undefined;

      return prisma.$transaction(async (tx) => {
        // Lock the master row. Concurrent updates to the same master queue here.
        const [locked] = await tx.$queryRaw<{ id: string }[]>`
          SELECT id FROM "MasterCv" WHERE id = ${existing.id} FOR UPDATE
        `;
        if (!locked) {
          throw masterCvNotFound();
        }

        const fresh = await tx.masterCv.findUniqueOrThrow({ where: { id: existing.id } });
        const freshParsed = parseMasterCvContent(fresh.contentJson, { legacyRead: true });
        const freshContent = freshParsed.ok ? freshParsed.normalized : currentContent;

        const resolveContent = contentProvided ? nextContent : freshContent;
        const resolveObjective =
          input.careerObjective !== undefined ? input.careerObjective : fresh.careerObjective;
        const resolvePreferences =
          input.preferences !== undefined
            ? (input.preferences ?? {})
            : ((fresh.preferencesJson as Record<string, unknown>) ?? {});

        const contentChanged = !deepEqual(resolveContent, freshContent);
        const metadataChanged =
          input.careerObjective !== undefined || input.preferences !== undefined;

        if (!contentChanged && !metadataChanged) {
          return { masterCv: fresh, revision: null, changed: false };
        }

        const updated = await tx.masterCv.update({
          where: { id: fresh.id },
          data: {
            contentJson: resolveContent as Prisma.InputJsonValue,
            careerObjective: resolveObjective ?? null,
            preferencesJson: resolvePreferences as Prisma.InputJsonValue,
            completeness: computeCompleteness(resolveContent),
          },
        });

        const last = await tx.masterCvRevision.findFirst({
          where: { masterCvId: fresh.id },
          orderBy: { version: "desc" },
          select: { version: true },
        });
        const version = (last?.version ?? 0) + 1;

        const revision = await tx.masterCvRevision.create({
          data: {
            masterCvId: fresh.id,
            version,
            contentJson: resolveContent as Prisma.InputJsonValue,
            note: input.note ?? null,
          },
        });

        return { masterCv: updated, revision, changed: true };
      });
    },
    { operation: "updateMasterCv", workspaceId: input.workspaceId }
  );
}

/**
 * Compatibility wrapper for existing callers: creates the master CV when the
 * workspace has none, otherwise updates it. New code should prefer
 * `createMasterCv` / `updateMasterCv` so intent (and revision creation) is
 * explicit.
 */
export async function upsertMasterCv(input: SaveMasterCvInput): Promise<DbResult<MasterCv>> {
  const current = await getMasterCv(input.workspaceId);
  if (!current.ok) return current;

  if (current.data) {
    const result = await updateMasterCv({
      workspaceId: input.workspaceId,
      content: input.content,
      careerObjective: input.careerObjective,
      preferences: input.preferences,
      note: input.note,
      actorUserId: input.actorUserId ?? input.uploadedByUserId,
    });
    if (!result.ok) return result;
    return { ok: true, data: result.data.masterCv };
  }

  return createMasterCv({
    workspaceId: input.workspaceId,
    content: input.content as Record<string, unknown>,
    careerObjective: input.careerObjective,
    preferences: input.preferences as Record<string, unknown> | undefined,
    uploadedByUserId: input.uploadedByUserId,
    actorUserId: input.actorUserId ?? input.uploadedByUserId,
    note: input.note ?? "Initial profile",
  });
}

// ---------------------------------------------------------------------------
// Internal helpers
// ---------------------------------------------------------------------------

type Tx = Parameters<Parameters<typeof prisma.$transaction>[0]>[0];

/** Create a revision inside an open transaction. */
async function createRevisionTx(
  tx: Tx,
  masterCvId: string,
  content: Record<string, unknown>,
  note: string,
  version: number
): Promise<MasterCvRevision> {
  return tx.masterCvRevision.create({
    data: { masterCvId, version, contentJson: content as Prisma.InputJsonValue, note },
  });
}

/** Structural deep equality for JSON values (objects, arrays, primitives). */
export function deepEqual(a: unknown, b: unknown): boolean {
  if (a === b) return true;
  if (typeof a !== typeof b) return false;
  if (a === null || b === null) return false;
  if (typeof a !== "object" || typeof b !== "object") return false;

  if (Array.isArray(a) || Array.isArray(b)) {
    if (!Array.isArray(a) || !Array.isArray(b)) return false;
    if (a.length !== b.length) return false;
    return a.every((item, index) => deepEqual(item, b[index]));
  }

  const ao = a as Record<string, unknown>;
  const bo = b as Record<string, unknown>;
  const aKeys = Object.keys(ao);
  const bKeys = Object.keys(bo);
  if (aKeys.length !== bKeys.length) return false;
  return aKeys.every((key) =>
    Object.prototype.hasOwnProperty.call(bo, key) && deepEqual(ao[key], bo[key])
  );
}
export async function getCandidateProfile(workspaceId: string) {
  try {
    return await prisma.candidateProfile.findFirst({ where: { workspaceId } });
  } catch (error) {
    throw toDbError(error, { operation: "getCandidateProfile" });
  }
}

/** Persist the normalized profile snapshot used for matching. */
export async function saveCandidateProfile(
  workspaceId: string,
  masterCvId: string,
  profileJson: unknown,
  skillsJson: unknown,
  seniority: string | null
) {
  try {
    return await prisma.candidateProfile.upsert({
      where: { workspaceId_masterCvId: { workspaceId, masterCvId } },
      update: { profileJson: profileJson as object, skillsJson: skillsJson as object, seniority },
      create: { workspaceId, masterCvId, profileJson: profileJson as object, skillsJson: skillsJson as object, seniority },
    });
  } catch (error) {
    throw toDbError(error, { operation: "saveCandidateProfile" });
  }
}

/** Persist a deterministic match analysis for a job. */
export async function saveMatchAnalysis(input: {
  workspaceId: string;
  jobId: string;
  profileId?: string | null;
  result: {
    score: number;
    band: string;
    breakdown: Record<string, number>;
    reasons: string[];
    matched: string[];
    missing: string[];
    concerns: string[];
    dimensions: unknown[];
    weights: Record<string, number>;
  };
  semanticDelta?: number | null;
  semanticJson?: unknown;
}) {
  try {
    return await prisma.matchAnalysis.upsert({
      where: { workspaceId_jobId: { workspaceId: input.workspaceId, jobId: input.jobId } },
      update: {
        profileId: input.profileId ?? null,
        score: input.result.score,
        band: input.result.band as never,
        breakdownJson: input.result.breakdown as object,
        reasonsJson: input.result.reasons as object,
        matchedJson: input.result.matched as object,
        missingJson: input.result.missing as object,
        concernsJson: input.result.concerns as object,
        evidenceJson: input.result.dimensions as object,
        weightsJson: input.result.weights as object,
        semanticDelta: input.semanticDelta ?? null,
        semanticJson: (input.semanticJson ?? null) as object,
        computedAt: new Date(),
      },
      create: {
        workspaceId: input.workspaceId,
        jobId: input.jobId,
        profileId: input.profileId ?? null,
        score: input.result.score,
        band: input.result.band as never,
        breakdownJson: input.result.breakdown as object,
        reasonsJson: input.result.reasons as object,
        matchedJson: input.result.matched as object,
        missingJson: input.result.missing as object,
        concernsJson: input.result.concerns as object,
        evidenceJson: input.result.dimensions as object,
        weightsJson: input.result.weights as object,
        semanticDelta: input.semanticDelta ?? null,
        semanticJson: (input.semanticJson ?? null) as object,
      },
    });
  } catch (error) {
    throw toDbError(error, { operation: "saveMatchAnalysis" });
  }
}

/** Rough profile completeness from the structured content's populated sections. */
export function computeCompleteness(content: Record<string, unknown>): number {
  const employment = content.employment ?? content.experience;
  const research = content.research ?? content.publications;
  const sections = [
    typeof content.summary === "string" || Array.isArray(content.summary),
    Array.isArray(employment) && (employment as unknown[]).length > 0,
    Array.isArray(content.education) && (content.education as unknown[]).length > 0,
    Array.isArray(content.skills) && (content.skills as unknown[]).length > 0,
    Array.isArray(research) && (research as unknown[]).length > 0,
    Array.isArray(content.certifications) && (content.certifications as unknown[]).length > 0,
    Array.isArray(content.languages) && (content.languages as unknown[]).length > 0,
  ];
  const filled = sections.filter(Boolean).length;
  return Math.round((filled / sections.length) * 100);
}

export type { CvStatus, MasterCv, MasterCvRevision };
