import { existsSync, readFileSync } from "fs";
import path from "path";
import { PrismaClient } from "@prisma/client";
import { hashPassword } from "better-auth/crypto";

/**
 * Loads `.env.local` and `.env` when run directly via `tsx` so `DATABASE_URL`
 * and optional `ADMIN_*` environment variables work cleanly without overwriting
 * variables already provided in the shell.
 */
function loadLocalEnvFiles(): void {
  const envFiles = [".env.local", ".env"];
  for (const filename of envFiles) {
    const fullPath = path.resolve(process.cwd(), filename);
    if (!existsSync(fullPath)) continue;

    const raw = readFileSync(fullPath, "utf8");
    for (const line of raw.split(/\r?\n/)) {
      const trimmed = line.trim();
      if (!trimmed || trimmed.startsWith("#")) continue;

      const eqIndex = trimmed.indexOf("=");
      if (eqIndex <= 0) continue;

      const key = trimmed.slice(0, eqIndex).trim();
      if (!key || process.env[key] !== undefined) continue;

      let value = trimmed.slice(eqIndex + 1).trim();
      if (
        (value.startsWith('"') && value.endsWith('"')) ||
        (value.startsWith("'") && value.endsWith("'"))
      ) {
        value = value.slice(1, -1);
      }
      process.env[key] = value;
    }
  }
}

interface ParsedArgs {
  name?: string;
  email?: string;
  password?: string;
}

function parseCliArgs(argv: readonly string[]): ParsedArgs {
  const parsed: ParsedArgs = {};

  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (!arg.startsWith("--")) continue;

    const eqIndex = arg.indexOf("=");
    let key: string;
    let value: string | undefined;

    if (eqIndex !== -1) {
      key = arg.slice(2, eqIndex);
      value = arg.slice(eqIndex + 1);
    } else {
      key = arg.slice(2);
      const next = argv[i + 1];
      if (next !== undefined && !next.startsWith("--")) {
        value = next;
        i += 1;
      }
    }

    if (key === "name" && value !== undefined) parsed.name = value;
    if (key === "email" && value !== undefined) parsed.email = value;
    if (key === "password" && value !== undefined) parsed.password = value;
  }

  return parsed;
}

function validateInputs(raw: ParsedArgs): { name: string; email: string; password: string } {
  const name = (raw.name ?? process.env.ADMIN_NAME ?? "").trim();
  const email = (raw.email ?? process.env.ADMIN_EMAIL ?? "").trim().toLowerCase();
  const password = raw.password ?? process.env.ADMIN_PASSWORD ?? "";

  if (!name) {
    throw new Error(
      'Missing admin name. Pass --name "Your Name" or set the ADMIN_NAME environment variable.'
    );
  }
  if (name.length > 191) {
    throw new Error("Admin name must be 191 characters or fewer.");
  }

  if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    throw new Error(
      'Missing or invalid admin email. Pass --email "admin@example.com" or set ADMIN_EMAIL.'
    );
  }
  if (email.length > 191) {
    throw new Error("Admin email must be 191 characters or fewer.");
  }

  if (!password || password.length < 8) {
    throw new Error(
      "Missing or weak admin password. Pass --password (minimum 8 characters) or set ADMIN_PASSWORD."
    );
  }

  return { name, email, password };
}

loadLocalEnvFiles();

const prisma = new PrismaClient();

async function main(): Promise<void> {
  const cliArgs = parseCliArgs(process.argv.slice(2));
  const { name, email, password } = validateInputs(cliArgs);

  const hashedPassword = await hashPassword(password);

  const result = await prisma.$transaction(async (tx) => {
    const superAdminRole = await tx.role.findUnique({
      where: { slug: "super_admin" },
      select: { id: true, slug: true, name: true },
    });

    if (!superAdminRole) {
      throw new Error(
        'System role "super_admin" was not found. Please run "npx tsx prisma/seed.ts" before creating an admin user.'
      );
    }

    const existingUser = await tx.user.findUnique({
      where: { email },
      select: { id: true },
    });

    const user = await tx.user.upsert({
      where: { email },
      update: {
        name,
        emailVerified: true,
        isActive: true,
      },
      create: {
        name,
        email,
        emailVerified: true,
        isActive: true,
      },
      select: {
        id: true,
        name: true,
        email: true,
      },
    });

    const existingAccount = await tx.account.findFirst({
      where: {
        userId: user.id,
        providerId: "credential",
      },
      select: { id: true },
    });

    if (existingAccount) {
      await tx.account.update({
        where: { id: existingAccount.id },
        data: {
          accountId: user.id,
          password: hashedPassword,
        },
      });
    } else {
      await tx.account.create({
        data: {
          userId: user.id,
          accountId: user.id,
          providerId: "credential",
          password: hashedPassword,
        },
      });
    }

    await tx.userRole.upsert({
      where: {
        userId_roleId: {
          userId: user.id,
          roleId: superAdminRole.id,
        },
      },
      update: {},
      create: {
        userId: user.id,
        roleId: superAdminRole.id,
      },
    });

    return {
      action: existingUser ? "updated" : "created",
      user,
      roleSlug: superAdminRole.slug,
    };
  });

  console.log(
    `Super Admin ${result.action} successfully: ${result.user.name} <${result.user.email}> (id: ${result.user.id}, role: ${result.roleSlug})`
  );
}

main()
  .catch((err: unknown) => {
    const message = err instanceof Error ? err.message : String(err);
    console.error(`Failed to provision super_admin: ${message}`);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
