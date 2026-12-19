"use server";

import crypto from "crypto";
import { revalidatePath } from "next/cache";
import { hashPassword, verifyPassword } from "better-auth/crypto";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requireAdmin, requireStaff } from "@/lib/rbac";
import { serializeDecimal, toPrismaDecimal } from "@/lib/billing/helpers";
import { fail, formatZodError, handleActionError, ok, type ActionResult } from "./_result";

const SYSTEM_ROLE_SLUGS = new Set([
  "super_admin",
  "admin",
  "project_manager",
  "staff",
  "client",
]);

const optionalTrimmed = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .optional()
    .nullable()
    .transform((v) => (v && v.length > 0 ? v : null));

const updateMyProfileSchema = z.object({
  name: z.string().trim().min(1, "Full name is required").max(191),
  designation: optionalTrimmed(120),
  phone: optionalTrimmed(50),
  emergencyContact: optionalTrimmed(191),
  notes: optionalTrimmed(4000),
  image: optionalTrimmed(2000),
});

const changePasswordSchema = z.object({
  currentPassword: z.string().optional().default(""),
  newPassword: z.string().min(8, "New password must be at least 8 characters").max(128),
});

const createUserAccountSchema = z.object({
  name: z.string().trim().min(1, "Full name is required").max(191),
  email: z.string().trim().email("Valid email is required").max(191),
  password: z.string().min(8, "Password must be at least 8 characters").max(128),
  designation: optionalTrimmed(120),
  roleIds: z.array(z.string().uuid("Invalid role ID")).min(1, "Select at least one role"),
  clientId: z.string().uuid("Invalid client ID").optional().nullable(),
});

const updateUserRolesSchema = z.object({
  userId: z.string().uuid("Invalid user ID"),
  isActive: z.boolean(),
  designation: optionalTrimmed(120),
  clientId: z.string().uuid("Invalid client ID").optional().nullable(),
  roleIds: z.array(z.string().uuid("Invalid role ID")),
});

const toggleUserPermSchema = z.object({
  userId: z.string().uuid("Invalid user ID"),
  moduleKey: z.string().trim().min(1).max(100),
  isEnabled: z.boolean(),
});

const resetUserPermSchema = z.object({
  userId: z.string().uuid("Invalid user ID"),
  moduleKey: z.string().trim().min(1).max(100),
});

const createRoleSchema = z.object({
  name: z.string().trim().min(2, "Role name must be at least 2 characters").max(100),
});

const updateRolePermsSchema = z.object({
  roleId: z.string().uuid("Invalid role ID"),
  permissions: z.array(
    z.object({
      moduleKey: z.string().trim().min(1).max(100),
      isEnabled: z.boolean(),
    })
  ),
});

const updateWorkspaceSchema = z.object({
  companyName: z.string().trim().min(1, "Company name is required").max(191),
  tagline: optionalTrimmed(255),
  address: optionalTrimmed(2000),
  email: optionalTrimmed(191),
  website: optionalTrimmed(191),
  phone: optionalTrimmed(64),
  vatBin: optionalTrimmed(100),
  logoFileId: z.string().uuid().optional().nullable(),
  logoUrl: optionalTrimmed(2000),
  primaryColor: z.string().trim().regex(/^#[0-9a-fA-F]{6}$/, "Invalid hex color").default("#4F46E5"),
  accentColor: z.string().trim().regex(/^#[0-9a-fA-F]{6}$/, "Invalid hex color").default("#16A34A"),
  footerNote: optionalTrimmed(2000),
  paymentInstructions: optionalTrimmed(4000),
  terms: optionalTrimmed(4000),
  currencyCode: z.string().trim().min(3).max(10).default("BDT"),
  vatRate: z.coerce.number().min(0).max(100).default(15),
  timezone: z.string().trim().min(2).max(64).default("Asia/Dhaka"),
  officeStart: z.string().trim().min(4).max(16).default("11:00"),
  officeEnd: z.string().trim().min(4).max(16).default("20:00"),
  weekendDay: z.coerce.number().int().min(0).max(6).default(5),
});

export interface SerializedMyProfile {
  id: string;
  name: string;
  email: string;
  designation: string | null;
  image: string | null;
  phone: string | null;
  emergencyContact: string | null;
  notes: string | null;
  roles: string[];
  hasCredentialPassword: boolean;
}

export interface SerializedSettingsUser {
  id: string;
  name: string;
  email: string;
  designation: string | null;
  image: string | null;
  isActive: boolean;
  clientId: string | null;
  clientCompanyName: string | null;
  roles: Array<{ id: string; slug: string; name: string }>;
  userPermissions: Array<{ moduleKey: string; isEnabled: boolean }>;
  createdAt: string;
}

export interface SerializedSettingsRole {
  id: string;
  slug: string;
  name: string;
  isSystem: boolean;
  userCount: number;
  permissions: Array<{ moduleKey: string; isEnabled: boolean }>;
}

export interface SerializedWorkspaceAdminSettings {
  companyName: string;
  tagline: string | null;
  address: string | null;
  email: string | null;
  website: string | null;
  phone: string | null;
  vatBin: string | null;
  logoFileId: string | null;
  logoUrl: string | null;
  primaryColor: string;
  accentColor: string;
  footerNote: string | null;
  paymentInstructions: string | null;
  terms: string | null;
  currencyCode: string;
  vatRate: number;
  timezone: string;
  officeStart: string;
  officeEnd: string;
  weekendDay: number;
  ticketWebhookEnabled: boolean;
  hasTicketWebhookSecret: boolean;
  ticketWebhookSecretMasked: string;
  ticketWebhookRotatedAt: string | null;
}

function maskSecret(secret: string | null): string {
  if (!secret) return "";
  if (secret.length <= 10) return "••••••••";
  return `${secret.slice(0, 6)}••••••••••••••••${secret.slice(-4)}`;
}

export async function getMyProfile(): Promise<ActionResult<SerializedMyProfile>> {
  try {
    const ctx = await requireStaff();
    const [user, employee, credAccount] = await Promise.all([
      prisma.user.findUnique({
        where: { id: ctx.userId },
        select: {
          id: true,
          name: true,
          email: true,
          designation: true,
          image: true,
        },
      }),
      prisma.employee.findUnique({
        where: { userId: ctx.userId },
        select: {
          phone: true,
          emergencyContact: true,
          notes: true,
          designation: true,
          avatarUrl: true,
        },
      }),
      prisma.account.findFirst({
        where: { userId: ctx.userId, providerId: "credential" },
        select: { id: true, password: true },
      }),
    ]);

    if (!user) return fail("User record not found.");

    return ok({
      id: user.id,
      name: user.name,
      email: user.email,
      designation: user.designation ?? employee?.designation ?? null,
      image: user.image ?? employee?.avatarUrl ?? null,
      phone: employee?.phone ?? null,
      emergencyContact: employee?.emergencyContact ?? null,
      notes: employee?.notes ?? null,
      roles: ctx.access.roles,
      hasCredentialPassword: Boolean(credAccount?.password),
    });
  } catch (err: unknown) {
    return handleActionError(err, "Failed to load profile");
  }
}

export async function updateMyProfile(
  input: z.input<typeof updateMyProfileSchema>
): Promise<ActionResult<{ updated: true }>> {
  try {
    const ctx = await requireStaff();
    const parsed = updateMyProfileSchema.safeParse(input);
    if (!parsed.success) return fail(formatZodError(parsed.error));

    const data = parsed.data;
    await prisma.$transaction(async (tx) => {
      const updatedUser = await tx.user.update({
        where: { id: ctx.userId },
        data: {
          name: data.name,
          designation: data.designation,
          ...(data.image !== undefined ? { image: data.image } : {}),
        },
        select: { email: true, image: true },
      });

      const empByUser = await tx.employee.findUnique({
        where: { userId: ctx.userId },
        select: { id: true },
      });

      if (empByUser) {
        await tx.employee.update({
          where: { id: empByUser.id },
          data: {
            fullName: data.name,
            designation: data.designation,
            phone: data.phone,
            emergencyContact: data.emergencyContact,
            notes: data.notes,
            avatarUrl: updatedUser.image,
          },
        });
      } else {
        const empByEmail = await tx.employee.findFirst({
          where: { email: updatedUser.email, userId: null },
          select: { id: true },
        });
        if (empByEmail) {
          await tx.employee.update({
            where: { id: empByEmail.id },
            data: {
              userId: ctx.userId,
              fullName: data.name,
              designation: data.designation,
              phone: data.phone,
              emergencyContact: data.emergencyContact,
              notes: data.notes,
              avatarUrl: updatedUser.image,
            },
          });
        }
      }
    });

    revalidatePath("/settings");
    revalidatePath("/dashboard");
    return ok({ updated: true });
  } catch (err: unknown) {
    return handleActionError(err, "Failed to update profile");
  }
}

export async function changeMyPassword(
  input: z.input<typeof changePasswordSchema>
): Promise<ActionResult<{ changed: true }>> {
  try {
    const ctx = await requireStaff();
    const parsed = changePasswordSchema.safeParse(input);
    if (!parsed.success) return fail(formatZodError(parsed.error));

    const { currentPassword, newPassword } = parsed.data;
    const existingCred = await prisma.account.findFirst({
      where: { userId: ctx.userId, providerId: "credential" },
      select: { id: true, password: true },
    });

    if (existingCred?.password) {
      if (!currentPassword) {
        return fail("Please enter your current password.");
      }
      const isValid = await verifyPassword({
        hash: existingCred.password,
        password: currentPassword,
      });
      if (!isValid) {
        return fail("Current password is incorrect.");
      }
    }

    const hashed = await hashPassword(newPassword);
    if (existingCred) {
      await prisma.account.update({
        where: { id: existingCred.id },
        data: { password: hashed },
      });
    } else {
      await prisma.account.create({
        data: {
          userId: ctx.userId,
          accountId: ctx.userId,
          providerId: "credential",
          password: hashed,
        },
      });
    }

    return ok({ changed: true });
  } catch (err: unknown) {
    return handleActionError(err, "Failed to change password");
  }
}

export async function listUsersAndRoles(): Promise<
  ActionResult<{
    users: SerializedSettingsUser[];
    roles: SerializedSettingsRole[];
    clients: Array<{ id: string; companyName: string }>;
  }>
> {
  try {
    await requireAdmin();

    const [usersRaw, rolesRaw, clientsRaw] = await Promise.all([
      prisma.user.findMany({
        orderBy: [{ isActive: "desc" }, { name: "asc" }],
        select: {
          id: true,
          name: true,
          email: true,
          designation: true,
          image: true,
          isActive: true,
          clientId: true,
          createdAt: true,
          client: { select: { companyName: true } },
          userRoles: {
            select: {
              role: { select: { id: true, slug: true, name: true } },
            },
          },
          userPermissions: {
            select: { moduleKey: true, isEnabled: true },
          },
        },
      }),
      prisma.role.findMany({
        orderBy: [{ isSystem: "desc" }, { name: "asc" }],
        select: {
          id: true,
          slug: true,
          name: true,
          isSystem: true,
          permissions: { select: { moduleKey: true, isEnabled: true } },
          _count: { select: { users: true } },
        },
      }),
      prisma.client.findMany({
        where: { status: { not: "archived" } },
        orderBy: { companyName: "asc" },
        select: { id: true, companyName: true },
      }),
    ]);

    const users: SerializedSettingsUser[] = usersRaw.map((u) => ({
      id: u.id,
      name: u.name,
      email: u.email,
      designation: u.designation,
      image: u.image,
      isActive: u.isActive,
      clientId: u.clientId,
      clientCompanyName: u.client?.companyName ?? null,
      roles: u.userRoles.map((ur) => ur.role),
      userPermissions: u.userPermissions,
      createdAt: u.createdAt.toISOString(),
    }));

    const roles: SerializedSettingsRole[] = rolesRaw.map((r) => ({
      id: r.id,
      slug: r.slug,
      name: r.name,
      isSystem: r.isSystem,
      userCount: r._count.users,
      permissions: r.permissions,
    }));

    return ok({ users, roles, clients: clientsRaw });
  } catch (err: unknown) {
    return handleActionError(err, "Failed to load users and roles");
  }
}

export async function createUserAccount(
  input: z.input<typeof createUserAccountSchema>
): Promise<ActionResult<{ userId: string }>> {
  try {
    const ctx = await requireAdmin();
    const parsed = createUserAccountSchema.safeParse(input);
    if (!parsed.success) return fail(formatZodError(parsed.error));

    const data = parsed.data;
    const emailLower = data.email.toLowerCase();

    const [existingUser, targetRoles] = await Promise.all([
      prisma.user.findUnique({ where: { email: emailLower }, select: { id: true } }),
      prisma.role.findMany({
        where: { id: { in: data.roleIds } },
        select: { id: true, slug: true },
      }),
    ]);

    if (existingUser) {
      return fail("An account with this email already exists.");
    }
    if (targetRoles.length === 0) {
      return fail("Selected role(s) were not found.");
    }

    const assigningSuperAdmin = targetRoles.some((r) => r.slug === "super_admin");
    if (assigningSuperAdmin && !ctx.access.isSuperAdmin) {
      return fail("Only a Super Admin can assign the super_admin role.");
    }

    const hasClientRole = targetRoles.some((r) => r.slug === "client");
    if (hasClientRole && !data.clientId) {
      return fail("Please select a linked Client for Client Portal accounts.");
    }

    const passwordHash = await hashPassword(data.password);

    const created = await prisma.$transaction(async (tx) => {
      const user = await tx.user.create({
        data: {
          name: data.name,
          email: emailLower,
          emailVerified: true,
          designation: data.designation,
          isActive: true,
          clientId: data.clientId ?? null,
        },
        select: { id: true },
      });

      await tx.account.create({
        data: {
          userId: user.id,
          accountId: user.id,
          providerId: "credential",
          password: passwordHash,
        },
      });

      await tx.userRole.createMany({
        data: targetRoles.map((r) => ({
          userId: user.id,
          roleId: r.id,
        })),
      });

      return user;
    });

    revalidatePath("/settings");
    return ok({ userId: created.id });
  } catch (err: unknown) {
    return handleActionError(err, "Failed to create user account");
  }
}

export async function updateUserRolesAndStatus(
  input: z.input<typeof updateUserRolesSchema>
): Promise<ActionResult<{ updated: true }>> {
  try {
    const ctx = await requireAdmin();
    const parsed = updateUserRolesSchema.safeParse(input);
    if (!parsed.success) return fail(formatZodError(parsed.error));

    const data = parsed.data;
    if (data.userId === ctx.userId && !data.isActive) {
      return fail("You cannot deactivate your own account.");
    }

    const [targetUser, requestedRoles] = await Promise.all([
      prisma.user.findUnique({
        where: { id: data.userId },
        select: {
          id: true,
          userRoles: { select: { role: { select: { slug: true } } } },
        },
      }),
      data.roleIds.length > 0
        ? prisma.role.findMany({
            where: { id: { in: data.roleIds } },
            select: { id: true, slug: true },
          })
        : Promise.resolve([]),
    ]);

    if (!targetUser) return fail("User not found.");

    const targetIsCurrentlySuperAdmin = targetUser.userRoles.some(
      (ur) => ur.role.slug === "super_admin"
    );
    const requestedHasSuperAdmin = requestedRoles.some((r) => r.slug === "super_admin");

    if (data.userId === ctx.userId && targetIsCurrentlySuperAdmin && !requestedHasSuperAdmin) {
      return fail("You cannot remove your own super_admin role.");
    }

    if (!ctx.access.isSuperAdmin && (targetIsCurrentlySuperAdmin || requestedHasSuperAdmin)) {
      return fail("Only a Super Admin can modify super_admin role assignments.");
    }

    await prisma.$transaction(async (tx) => {
      await tx.user.update({
        where: { id: data.userId },
        data: {
          isActive: data.isActive,
          designation: data.designation,
          clientId: data.clientId ?? null,
        },
      });

      await tx.userRole.deleteMany({ where: { userId: data.userId } });

      if (requestedRoles.length > 0) {
        await tx.userRole.createMany({
          data: requestedRoles.map((r) => ({
            userId: data.userId,
            roleId: r.id,
          })),
        });
      }

      // Immediately revoke active sessions if deactivated
      if (!data.isActive) {
        await tx.session.deleteMany({ where: { userId: data.userId } });
      }
    });

    revalidatePath("/settings");
    return ok({ updated: true });
  } catch (err: unknown) {
    return handleActionError(err, "Failed to update user roles and status");
  }
}

export async function toggleUserPermissionOverride(
  input: z.input<typeof toggleUserPermSchema>
): Promise<ActionResult<{ updated: true }>> {
  try {
    await requireAdmin();
    const parsed = toggleUserPermSchema.safeParse(input);
    if (!parsed.success) return fail(formatZodError(parsed.error));

    const { userId, moduleKey, isEnabled } = parsed.data;
    await prisma.userPermission.upsert({
      where: { userId_moduleKey: { userId, moduleKey } },
      update: { isEnabled },
      create: { userId, moduleKey, isEnabled },
    });

    revalidatePath("/settings");
    return ok({ updated: true });
  } catch (err: unknown) {
    return handleActionError(err, "Failed to update user permission override");
  }
}

export async function resetUserPermissionOverride(
  input: z.input<typeof resetUserPermSchema>
): Promise<ActionResult<{ reset: true }>> {
  try {
    await requireAdmin();
    const parsed = resetUserPermSchema.safeParse(input);
    if (!parsed.success) return fail(formatZodError(parsed.error));

    await prisma.userPermission.deleteMany({
      where: { userId: parsed.data.userId, moduleKey: parsed.data.moduleKey },
    });

    revalidatePath("/settings");
    return ok({ reset: true });
  } catch (err: unknown) {
    return handleActionError(err, "Failed to reset user permission override");
  }
}

export async function createCustomRole(
  input: z.input<typeof createRoleSchema>
): Promise<ActionResult<{ id: string; slug: string; name: string }>> {
  try {
    await requireAdmin();
    const parsed = createRoleSchema.safeParse(input);
    if (!parsed.success) return fail(formatZodError(parsed.error));

    const name = parsed.data.name;
    const slug = name
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "_")
      .replace(/^_+|_+$/g, "")
      .slice(0, 64);

    if (!slug) return fail("Role name must contain alphanumeric characters.");

    const existing = await prisma.role.findUnique({ where: { slug }, select: { id: true } });
    if (existing) return fail(`Role "${slug}" already exists.`);

    const role = await prisma.role.create({
      data: { slug, name, isSystem: false },
      select: { id: true, slug: true, name: true },
    });

    revalidatePath("/settings");
    return ok(role);
  } catch (err: unknown) {
    return handleActionError(err, "Failed to create custom role");
  }
}

export async function deleteCustomRole(
  roleId: string
): Promise<ActionResult<{ deleted: true }>> {
  try {
    await requireAdmin();
    if (!z.string().uuid().safeParse(roleId).success) {
      return fail("Invalid role ID.");
    }

    const role = await prisma.role.findUnique({
      where: { id: roleId },
      select: { id: true, slug: true, isSystem: true },
    });
    if (!role) return fail("Role not found.");
    if (role.isSystem || SYSTEM_ROLE_SLUGS.has(role.slug)) {
      return fail("System roles cannot be deleted.");
    }

    await prisma.role.delete({ where: { id: roleId } });
    revalidatePath("/settings");
    return ok({ deleted: true });
  } catch (err: unknown) {
    return handleActionError(err, "Failed to delete custom role");
  }
}

export async function updateRolePermissions(
  input: z.input<typeof updateRolePermsSchema>
): Promise<ActionResult<{ updated: true }>> {
  try {
    await requireAdmin();
    const parsed = updateRolePermsSchema.safeParse(input);
    if (!parsed.success) return fail(formatZodError(parsed.error));

    const { roleId, permissions } = parsed.data;
    const role = await prisma.role.findUnique({
      where: { id: roleId },
      select: { id: true, slug: true },
    });
    if (!role) return fail("Role not found.");
    if (role.slug === "super_admin") {
      return fail("Super Admin always has full access and cannot be restricted.");
    }

    // Atomic replacement inside a single transaction
    await prisma.$transaction(async (tx) => {
      await tx.rolePermission.deleteMany({ where: { roleId } });
      if (permissions.length > 0) {
        await tx.rolePermission.createMany({
          data: permissions.map((p) => ({
            roleId,
            moduleKey: p.moduleKey,
            isEnabled: p.isEnabled,
          })),
        });
      }
    });

    revalidatePath("/settings");
    return ok({ updated: true });
  } catch (err: unknown) {
    return handleActionError(err, "Failed to update role permissions");
  }
}

export async function getWorkspaceAdminSettings(): Promise<
  ActionResult<SerializedWorkspaceAdminSettings>
> {
  try {
    await requireAdmin();
    const row = await prisma.workspaceSetting.findUnique({
      where: { singletonKey: "default" },
    });

    const resolvedLogoUrl = row?.logoFileId
      ? `/api/files/${row.logoFileId}`
      : (row?.logoUrl ?? null);

    return ok({
      companyName: row?.companyName ?? "CodeNext IT",
      tagline: row?.tagline ?? "Software · Cloud · Creative",
      address: row?.address ?? null,
      email: row?.email ?? null,
      website: row?.website ?? null,
      phone: row?.phone ?? null,
      vatBin: row?.vatBin ?? null,
      logoFileId: row?.logoFileId ?? null,
      logoUrl: resolvedLogoUrl,
      primaryColor: row?.primaryColor ?? "#4F46E5",
      accentColor: row?.accentColor ?? "#16A34A",
      footerNote: row?.footerNote ?? "Thank you for your business.",
      paymentInstructions: row?.paymentInstructions ?? null,
      terms: row?.terms ?? null,
      currencyCode: row?.currencyCode ?? "BDT",
      vatRate: row ? serializeDecimal(row.vatRate) : 15,
      timezone: row?.timezone ?? "Asia/Dhaka",
      officeStart: row?.officeStart ?? "11:00",
      officeEnd: row?.officeEnd ?? "20:00",
      weekendDay: row?.weekendDay ?? 5,
      ticketWebhookEnabled: row?.ticketWebhookEnabled ?? false,
      hasTicketWebhookSecret: Boolean(row?.ticketWebhookSecret),
      ticketWebhookSecretMasked: maskSecret(row?.ticketWebhookSecret ?? null),
      ticketWebhookRotatedAt: row?.ticketWebhookRotatedAt?.toISOString() ?? null,
    });
  } catch (err: unknown) {
    return handleActionError(err, "Failed to load workspace settings");
  }
}

export async function updateWorkspaceSettings(
  input: z.input<typeof updateWorkspaceSchema>
): Promise<ActionResult<{ updated: true }>> {
  try {
    await requireAdmin();
    const parsed = updateWorkspaceSchema.safeParse(input);
    if (!parsed.success) return fail(formatZodError(parsed.error));

    const d = parsed.data;
    const payload = {
      companyName: d.companyName,
      tagline: d.tagline,
      address: d.address,
      email: d.email,
      website: d.website,
      phone: d.phone,
      vatBin: d.vatBin,
      ...(d.logoFileId !== undefined ? { logoFileId: d.logoFileId } : {}),
      ...(d.logoUrl !== undefined ? { logoUrl: d.logoUrl } : {}),
      primaryColor: d.primaryColor,
      accentColor: d.accentColor,
      footerNote: d.footerNote,
      paymentInstructions: d.paymentInstructions,
      terms: d.terms,
      currencyCode: d.currencyCode.toUpperCase(),
      vatRate: toPrismaDecimal(d.vatRate),
      timezone: d.timezone,
      officeStart: d.officeStart,
      officeEnd: d.officeEnd,
      weekendDay: d.weekendDay,
    };

    await prisma.workspaceSetting.upsert({
      where: { singletonKey: "default" },
      update: payload,
      create: {
        singletonKey: "default",
        ...payload,
      },
    });

    revalidatePath("/settings");
    revalidatePath("/login");
    return ok({ updated: true });
  } catch (err: unknown) {
    return handleActionError(err, "Failed to save workspace settings");
  }
}

export async function toggleTicketWebhook(
  enabled: boolean
): Promise<ActionResult<{ enabled: boolean }>> {
  try {
    await requireAdmin();
    await prisma.workspaceSetting.upsert({
      where: { singletonKey: "default" },
      update: { ticketWebhookEnabled: enabled },
      create: { singletonKey: "default", ticketWebhookEnabled: enabled },
    });
    revalidatePath("/settings");
    return ok({ enabled });
  } catch (err: unknown) {
    return handleActionError(err, "Failed to update ticket webhook status");
  }
}

export async function revealTicketWebhookSecret(): Promise<ActionResult<{ secret: string }>> {
  try {
    await requireAdmin();
    const row = await prisma.workspaceSetting.findUnique({
      where: { singletonKey: "default" },
      select: { ticketWebhookSecret: true },
    });
    return ok({ secret: row?.ticketWebhookSecret ?? "" });
  } catch (err: unknown) {
    return handleActionError(err, "Failed to reveal ticket webhook secret");
  }
}

export async function rotateTicketWebhookSecret(): Promise<
  ActionResult<{ secret: string; masked: string; rotatedAt: string }>
> {
  try {
    await requireAdmin();
    const secret = crypto.randomBytes(32).toString("hex");
    const rotatedAt = new Date();

    await prisma.workspaceSetting.upsert({
      where: { singletonKey: "default" },
      update: {
        ticketWebhookSecret: secret,
        ticketWebhookRotatedAt: rotatedAt,
      },
      create: {
        singletonKey: "default",
        ticketWebhookSecret: secret,
        ticketWebhookRotatedAt: rotatedAt,
      },
    });

    revalidatePath("/settings");
    return ok({
      secret,
      masked: maskSecret(secret),
      rotatedAt: rotatedAt.toISOString(),
    });
  } catch (err: unknown) {
    return handleActionError(err, "Failed to rotate ticket webhook secret");
  }
}
