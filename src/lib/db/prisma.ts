// ---------------------------------------------------------------------------
// Database client (server-only)
// ---------------------------------------------------------------------------
// A single PrismaClient per process. In development, Next.js hot-reloads modules
// and would otherwise create a new client (and a new connection pool) on every
// reload, exhausting connections. We attach the client to the dev-global object
// so it is reused. In production there is one module instance, so a plain
// module-scoped variable is sufficient.
//
// This module is server-only: it imports `server-only`, so any client-bundle
// import fails the build. Credentials come from the environment and are never
// logged or exposed to the browser.
import "server-only";

import { PrismaClient } from "@prisma/client";

const g = globalThis as unknown as { prisma?: PrismaClient };

export const prisma: PrismaClient =
  g.prisma ??
  new PrismaClient({
    log: process.env.NODE_ENV === "production" ? ["error", "warn"] : ["warn", "error"],
  });

if (process.env.NODE_ENV !== "production") {
  g.prisma = prisma;
}

export type PrismaClientType = PrismaClient;