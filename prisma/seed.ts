import { PrismaClient } from "@prisma/client";
import { hashPassword } from "better-auth/crypto";

const prisma = new PrismaClient();

const ALL_MODULE_KEYS = [
  // Active STAFF_GROUPS module keys (18 live modules)
  "dashboard",
  "vault",
  "notes",
  "team",
  "attendance",
  "leave",
  "infrastructure_generator",
  "domain_tracker",
  "reminders_renewals",
  "clients",
  "agreements",
  "projects",
  "finance_quotes",
  "finance_invoices",
  "finance_transactions",
  "finance_reports",
  "settings",
  "billing_services",
  "billing_licenses",
] as const;

type ModuleKey = (typeof ALL_MODULE_KEYS)[number];

interface SystemRoleSeed {
  slug: string;
  name: string;
  enabledModules: readonly ModuleKey[];
}

const SYSTEM_ROLES: readonly SystemRoleSeed[] = [
  {
    slug: "super_admin",
    name: "Super Admin",
    enabledModules: ALL_MODULE_KEYS,
  },
  {
    slug: "admin",
    name: "Admin",
    enabledModules: ALL_MODULE_KEYS,
  },
  {
    slug: "project_manager",
    name: "Project Manager",
    enabledModules: [
      "dashboard",
      "vault",
      "notes",
      "team",
      "attendance",
      "leave",
      "infrastructure_generator",
      "domain_tracker",
      "reminders_renewals",
      "clients",
      "agreements",
      "projects",
      "finance_quotes",
      "finance_invoices",
      "billing_services",
      "billing_licenses",
      "settings",
    ],
  },
  {
    slug: "staff",
    name: "Staff",
    enabledModules: [
      "dashboard",
      "vault",
      "notes",
      "attendance",
      "leave",
      "projects",
      "settings",
    ],
  },
  {
    slug: "client",
    name: "Client",
    enabledModules: [],
  },
];

async function main() {
  console.log("Seeding CodeNext IT HQ v2 system roles, permissions, and workspace settings...");

  let superAdminRoleId: string | null = null;

  for (const roleSeed of SYSTEM_ROLES) {
    const role = await prisma.role.upsert({
      where: { slug: roleSeed.slug },
      update: {
        name: roleSeed.name,
        isSystem: true,
      },
      create: {
        slug: roleSeed.slug,
        name: roleSeed.name,
        isSystem: true,
      },
    });

    if (roleSeed.slug === "super_admin") {
      superAdminRoleId = role.id;
    }

    const enabledSet = new Set<string>(roleSeed.enabledModules);

    await Promise.all(
      ALL_MODULE_KEYS.map((moduleKey) =>
        prisma.rolePermission.upsert({
          where: {
            roleId_moduleKey: {
              roleId: role.id,
              moduleKey,
            },
          },
          update: {},
          create: {
            roleId: role.id,
            moduleKey,
            isEnabled: enabledSet.has(moduleKey),
          },
        })
      )
    );
  }

  const workspaceData = {
    companyName: "CodeNext IT",
    tagline: "Software · Cloud · Creative",
    address: "4th Floor, Hazi Akbar Ali Super Market, Abdul Hamid Road, Pabna",
    phone: "+8801788428280",
    email: "info@codenextit.com.bd",
    website: "codenextit.com.bd",
    primaryColor: "#4F46E5",
    accentColor: "#16A34A",
    footerNote: "Thank you for your business.",
    currencyCode: "BDT",
    vatRate: 15,
    timezone: "Asia/Dhaka",
    officeStart: "11:00",
    officeEnd: "19:00",
    weekendDay: 5,
  };

  await prisma.workspaceSetting.upsert({
    where: { singletonKey: "default" },
    update: workspaceData,
    create: {
      singletonKey: "default",
      ...workspaceData,
      ticketWebhookEnabled: false,
    },
  });

  if (!superAdminRoleId) {
    throw new Error("super_admin role was not seeded.");
  }

  const superAdminEmail = (
    process.env.SEED_SUPER_ADMIN_EMAIL?.trim() || "info@codenextit.com.bd"
  ).toLowerCase();
  const superAdminName = "Md. Ismail Hossain";
  const superAdminPassword =
    process.env.SEED_SUPER_ADMIN_PASSWORD?.trim() || "CodeNext@2026!";
  const hashedPassword = await hashPassword(superAdminPassword);

  const superAdminUser = await prisma.user.upsert({
    where: { email: superAdminEmail },
    update: {
      name: superAdminName,
      emailVerified: true,
      isActive: true,
    },
    create: {
      email: superAdminEmail,
      name: superAdminName,
      emailVerified: true,
      isActive: true,
    },
  });

  await prisma.userRole.upsert({
    where: {
      userId_roleId: {
        userId: superAdminUser.id,
        roleId: superAdminRoleId,
      },
    },
    update: {},
    create: {
      userId: superAdminUser.id,
      roleId: superAdminRoleId,
    },
  });

  const existingCredentialAccount = await prisma.account.findFirst({
    where: {
      userId: superAdminUser.id,
      providerId: "credential",
    },
    select: { id: true },
  });

  if (existingCredentialAccount) {
    await prisma.account.update({
      where: { id: existingCredentialAccount.id },
      data: {
        accountId: superAdminUser.id,
        password: hashedPassword,
      },
    });
  } else {
    await prisma.account.create({
      data: {
        userId: superAdminUser.id,
        providerId: "credential",
        accountId: superAdminUser.id,
        password: hashedPassword,
      },
    });
  }

  console.log(`Seeded super_admin account: ${superAdminEmail}`);
  console.log("Seed completed successfully.");
}

main()
  .catch((err) => {
    console.error("Seed failed:", err);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
