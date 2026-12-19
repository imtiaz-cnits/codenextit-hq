import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();

const ALL_MODULE_KEYS = [
  // Existing STAFF_GROUPS (20 unique module keys)
  "dashboard",
  "vault",
  "notes",
  "team",
  "attendance",
  "leave",
  "infrastructure_generator",
  "domain_tracker",
  "reminders_renewals",
  "leads_pipeline",
  "clients",
  "agreements",
  "projects",
  "tasks",
  "finance_quotes",
  "finance_invoices",
  "finance_transactions",
  "payroll",
  "finance_reports",
  "settings",
  // New v2 module keys
  "billing_services",
  "billing_licenses",
  "support_tickets",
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
      "leads_pipeline",
      "clients",
      "agreements",
      "projects",
      "tasks",
      "finance_quotes",
      "finance_invoices",
      "billing_services",
      "billing_licenses",
      "support_tickets",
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
      "tasks",
      "support_tickets",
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

  await prisma.workspaceSetting.upsert({
    where: { singletonKey: "default" },
    update: {},
    create: {
      singletonKey: "default",
      companyName: "CodeNext IT",
      tagline: "Software · Cloud · Creative",
      address: "House 23, Road 5, Dhanmondi, Dhaka 1205, Bangladesh",
      email: "info@codenextit.com",
      website: "codenextit.com",
      primaryColor: "#4F46E5",
      accentColor: "#16A34A",
      footerNote: "Thank you for your business.",
      currencyCode: "BDT",
      vatRate: 15,
      timezone: "Asia/Dhaka",
      officeStart: "11:00",
      officeEnd: "20:00",
      weekendDay: 5,
      ticketWebhookEnabled: false,
    },
  });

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
