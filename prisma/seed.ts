// ---------------------------------------------------------------------------
// Development seed
// ---------------------------------------------------------------------------
// Creates a clearly-labelled development identity and workspace so the
// persistence layer can be exercised locally.
//
// Safety:
//  - Idempotent: safe to run repeatedly. It looks up by the fixed dev email and
//    reuses existing rows rather than duplicating them.
//  - Never creates production credentials. There is no password hash; the User
//    record is a durable identity, not a login account (authentication is
//    deferred). `isDev` flags mark every row it creates.
//  - Refuses to run unless SEED_DEV=true is set, so it cannot be invoked by
//    accident in a production-like environment.
//
// Run with: npm run db:seed
import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();

const DEV_EMAIL = process.env.LGA_DEV_USER_EMAIL ?? "dev@lagomium.local";

async function main() {
  if (process.env.NODE_ENV === "production") {
    throw new Error("Refusing to run the development seed in production.");
  }
  if (process.env.SEED_DEV !== "true") {
    console.log("Skipping dev seed: set SEED_DEV=true to create the local development user/workspace.");
    return;
  }

  // Dev user (idempotent by unique email). No password is stored: authentication
  // is deferred and this is a durable identity, not a login account.
  const user = await prisma.user.upsert({
    where: { email: DEV_EMAIL },
    update: { isDev: true },
    create: { email: DEV_EMAIL, name: "Local Development User", isDev: true },
  });

  // Dev workspace (idempotent: reuse an existing dev workspace owned by this user).
  const existingMembership = await prisma.membership.findFirst({
    where: { userId: user.id, role: "OWNER", workspace: { isDev: true } },
    include: { workspace: true },
  });

  let workspace: { id: string; name: string };
  if (existingMembership) {
    workspace = existingMembership.workspace;
    console.log(`Dev workspace reused: ${workspace.name} (${workspace.id})`);
  } else {
    const created = await prisma.workspace.create({
      data: { name: "Local Development Workspace", isDev: true },
    });
    await prisma.membership.create({
      data: { workspaceId: created.id, userId: user.id, role: "OWNER" },
    });
    workspace = { id: created.id, name: created.name };
    console.log(`Dev workspace created: ${workspace.name} (${workspace.id})`);
  }

  // A few platform-level model defaults (placeholder ids). These are config rows
  // only; the model router is M2 and validates against the provider catalog.
  const platformDefaults: Array<{ task: string; modelId: string }> = [
    { task: "job_analysis", modelId: "openrouter/auto" },
    { task: "semantic_match", modelId: "openrouter/auto" },
    { task: "cover_letter", modelId: "openrouter/auto" },
  ];
  for (const d of platformDefaults) {
    await prisma.platformTaskModelConfig.upsert({
      where: { task: d.task },
      update: {},
      create: { task: d.task, modelId: d.modelId, fallbackModelIds: [] },
    });
  }

  console.log("Dev seed complete.");
  console.log(`  user:      ${DEV_EMAIL} (${user.id}, no credential — authentication deferred)`);
  console.log(`  workspace: ${workspace.name} (${workspace.id})`);
  console.log("  NOTE: this is a local development identity, NOT an authenticated account.");
}

main()
  .catch((error) => {
    console.error("Dev seed failed:", error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });