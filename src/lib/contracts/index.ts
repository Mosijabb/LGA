/**
 * Extension-point contracts.
 *
 * The approved stack for this template does NOT include a database or
 * authentication (see ARCHITECTURE.md §7). These interfaces exist so that a fork
 * can add its own persistence or auth layer without editing the shared core:
 *
 *   - Define an implementation against one of these interfaces.
 *   - Inject it (or export a factory) from the application's feature/route code.
 *   - The shared app code never imports a concrete driver.
 *
 * Nothing here is required to run the template, and none of it ships a real
 * driver. Keeping the seam explicit prevents the template from quietly growing a
 * database/auth dependency it does not support.
 */

// ---------------------------------------------------------------------------
// Persistence
// ---------------------------------------------------------------------------

/** A minimal, provider-agnostic record shape. */
export interface Record {
  id: string;
  createdAt: string;
  updatedAt: string;
}

/**
 * A repository for a single entity.
 *
 * This is intentionally tiny: it captures the operations the template's patterns
 * rely on (find by id, list, create, update, delete) without imposing a query
 * language or a schema. Applications extend it with domain-specific methods.
 *
 * Implementations must be safe for concurrent use and should not over-fetch.
 */
export interface Repository<T extends Record, CreateInput = Omit<T, "id" | "createdAt" | "updatedAt">> {
  findById(id: string): Promise<T | null>;
  list(options?: { limit?: number; cursor?: string }): Promise<{ items: T[]; nextCursor?: string }>;
  create(input: CreateInput): Promise<T>;
  update(id: string, patch: Partial<CreateInput>): Promise<T | null>;
  delete(id: string): Promise<boolean>;
}

/** A factory that returns a repository for a given entity name. */
export interface Database {
  /** Returns (and lazily creates) a repository for `entity`. */
  repository<T extends Record>(entity: string): Repository<T>;
}

// ---------------------------------------------------------------------------
// Authentication
// ---------------------------------------------------------------------------

/** The authenticated principal a session resolves to. */
export interface SessionUser {
  id: string;
  email?: string;
  /** Display label; templates should not assume a name field exists. */
  name?: string | null;
  /** Arbitrary role/permission claims. */
  roles?: string[];
}

/**
 * The slice of session state the app needs.
 *
 * This does not dictate a provider (Auth.js, Clerk, Supabase, a custom cookie,
 * etc.). An application supplies an implementation that reads the current
 * request/session; the template stays provider-agnostic.
 */
export interface Session {
  user: SessionUser | null;
}

export interface Auth {
  /** Returns the current session, or `null` when anonymous. */
  getSession(): Promise<Session>;
  /** Guard for route handlers: throws/returns a 401-shaped result when anonymous. */
  requireUser(): Promise<SessionUser>;
}