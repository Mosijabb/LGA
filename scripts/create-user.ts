/**
 * Create or update a sign-in account (there is no public sign-up).
 *
 *   npm run user:create -- --email you@example.com [--name "Your Name"] [--shared | --workspace <id>] [--yes]
 *
 * - Password: prompted without echo, or read from LGA_NEW_PASSWORD (for CI).
 *   At least 12 characters. Setting a new password signs out existing sessions.
 * - --shared: also join the "Shared Workspace" used in open-access (local) mode,
 *   so data collected there is visible after signing in.
 * - --workspace <id>: join that workspace instead.
 * - Without either, a user with no workspace gets a new "My Workspace".
 *   Sign-in uses the most recently joined workspace.
 * - Targets DATABASE_URL (Prisma also reads .env). The host is shown and must be
 *   confirmed unless --yes is given.
 */
import { createInterface } from "node:readline";
import { PrismaClient } from "@prisma/client";

import { MIN_PASSWORD_LENGTH, hashPassword } from "../src/lib/auth/password";

const SHARED_WORKSPACE_EMAIL = "shared@lagomium.local";

function arg(name: string): string | undefined {
  const i = process.argv.indexOf(`--${name}`);
  return i === -1 ? undefined : process.argv[i + 1];
}
const flag = (name: string) => process.argv.includes(`--${name}`);

function fail(message: string): never {
  console.error(`Error: ${message}`);
  process.exit(1);
}

function ask(question: string, hidden = false): Promise<string> {
  return new Promise((resolve) => {
    const rl = createInterface({ input: process.stdin, output: process.stdout, terminal: true });
    if (hidden) {
      // Print the prompt, then swallow echoed characters.
      const write = (rl as unknown as { _writeToOutput: (s: string) => void })._writeToOutput;
      (rl as unknown as { _writeToOutput: (s: string) => void })._writeToOutput = (s: string) => {
        if (s.includes(question)) write.call(rl, s);
      };
    }
    rl.question(question, (answer) => {
      rl.close();
      if (hidden) process.stdout.write("\n");
      resolve(answer);
    });
  });
}

function dbHost(): string {
  const url = process.env.DATABASE_URL ?? "";
  try {
    const u = new URL(url);
    return `${u.hostname}${u.pathname}`;
  } catch {
    return "(DATABASE_URL from .env)";
  }
}

async function main() {
  const email = arg("email")?.trim().toLowerCase();
  if (!email || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) fail("pass a valid --email.");
  const name = arg("name") ?? null;
  const workspaceArg = arg("workspace");
  const joinShared = flag("shared");
  if (workspaceArg && joinShared) fail("use either --shared or --workspace, not both.");

  // Same resolution as Prisma: an exported DATABASE_URL wins over .env.
  if (!process.env.DATABASE_URL) {
    try {
      process.loadEnvFile(".env");
    } catch {
      /* no .env: Prisma will report the missing DATABASE_URL */
    }
  }
  const prisma = new PrismaClient();
  try {
    console.log(`Database: ${dbHost()}`);
    if (!flag("yes")) {
      const answer = await ask(`Create or update the account ${email} here? [y/N] `);
      if (answer.trim().toLowerCase() !== "y") fail("cancelled.");
    }

    const password = process.env.LGA_NEW_PASSWORD ?? (await ask("New password (hidden): ", true));
    if (password.length < MIN_PASSWORD_LENGTH) fail(`the password must be at least ${MIN_PASSWORD_LENGTH} characters.`);
    if (!process.env.LGA_NEW_PASSWORD) {
      const again = await ask("Repeat password: ", true);
      if (again !== password) fail("the passwords do not match.");
    }

    const user = await prisma.user.upsert({
      where: { email },
      update: { passwordHash: hashPassword(password), ...(name ? { name } : {}) },
      create: { email, name, passwordHash: hashPassword(password) },
      select: { id: true },
    });
    const revoked = await prisma.session.deleteMany({ where: { userId: user.id } });

    let workspaceId: string | null = workspaceArg ?? null;
    if (joinShared) {
      const shared = await prisma.membership.findFirst({
        where: { user: { email: SHARED_WORKSPACE_EMAIL }, role: "OWNER", workspace: { isDev: true } },
        select: { workspaceId: true },
      });
      if (!shared) fail("no Shared Workspace found in this database.");
      workspaceId = shared.workspaceId;
    }

    if (workspaceId) {
      const ws = await prisma.workspace.findUnique({ where: { id: workspaceId }, select: { id: true, name: true } });
      if (!ws) fail(`workspace ${workspaceId} does not exist.`);
      const existing = await prisma.membership.findFirst({ where: { userId: user.id, workspaceId }, select: { id: true } });
      if (!existing) {
        await prisma.membership.create({ data: { userId: user.id, workspaceId, role: "OWNER" } });
      }
      console.log(`Workspace: ${ws.name} (${ws.id})`);
    } else {
      const any = await prisma.membership.findFirst({ where: { userId: user.id }, select: { id: true } });
      if (!any) {
        const ws = await prisma.workspace.create({ data: { name: "My Workspace" }, select: { id: true } });
        await prisma.membership.create({ data: { userId: user.id, workspaceId: ws.id, role: "OWNER" } });
        console.log(`Workspace: My Workspace (${ws.id})`);
      }
    }

    console.log(`Account ready: ${email}${revoked.count ? ` (${revoked.count} old session(s) signed out)` : ""}`);
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
