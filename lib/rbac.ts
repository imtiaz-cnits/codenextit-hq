import { headers } from "next/headers";
import { auth, type BetterAuthSession } from "./auth";
import { prisma } from "./prisma";

export class AuthError extends Error {
  readonly status: 401 | 403;

  constructor(message: string, status: 401 | 403) {
    super(message);
    this.name = "AuthError";
    this.status = status;
  }
}

export interface EffectiveAccess {
  roles: string[];
  permissions: string[];
  isSuperAdmin: boolean;
  isAdmin: boolean;
  isStaff: boolean;
  isClient: boolean;
}

export interface AuthorizedContext {
  session: BetterAuthSession;
  userId: string;
  access: EffectiveAccess;
}

/**
 * Reads the active Better Auth HttpOnly cookie session on the server.
 * Accepts optional Request headers (for Route Handlers) or automatically reads Next.js request headers.
 */
export async function getServerSession(requestHeaders?: Headers): Promise<BetterAuthSession | null> {
  const hdrs = requestHeaders ?? (await headers());
  const session = await auth.api.getSession({ headers: hdrs });
  if (!session?.user) return null;

  const isActive = (session.user as { isActive?: boolean }).isActive;
  if (isActive === false) return null;

  return session;
}

/**
 * Resolves a user's roles and effective module permissions concurrently.
 * Merges role_permissions with user_permissions overrides, honoring explicit
 * `isEnabled: false` revocations over role-granted modules.
 */
export async function getEffectivePermissions(userId: string): Promise<EffectiveAccess> {
  const [userRoles, userOverrides] = await Promise.all([
    prisma.userRole.findMany({
      where: { userId },
      select: {
        roleId: true,
        role: {
          select: {
            slug: true,
            permissions: {
              where: { isEnabled: true },
              select: { moduleKey: true },
            },
          },
        },
      },
    }),
    prisma.userPermission.findMany({
      where: { userId },
      select: {
        moduleKey: true,
        isEnabled: true,
      },
    }),
  ]);

  const roles = userRoles.map((ur) => ur.role.slug);
  const isSuperAdmin = roles.includes("super_admin");
  const isAdmin = isSuperAdmin || roles.includes("admin");
  const isStaff = roles.length > 0 && roles.some((slug) => slug !== "client");
  const isClient = roles.includes("client");

  const effective = new Set<string>();
  for (const ur of userRoles) {
    for (const perm of ur.role.permissions) {
      effective.add(perm.moduleKey);
    }
  }

  for (const override of userOverrides) {
    if (override.isEnabled) {
      effective.add(override.moduleKey);
    } else {
      effective.delete(override.moduleKey);
    }
  }

  return {
    roles,
    permissions: Array.from(effective),
    isSuperAdmin,
    isAdmin,
    isStaff,
    isClient,
  };
}

/**
 * Ensures the caller is an authenticated, active staff member (any non-client role).
 */
export async function requireStaff(requestHeaders?: Headers): Promise<AuthorizedContext> {
  const session = await getServerSession(requestHeaders);
  if (!session) {
    throw new AuthError("Unauthorized", 401);
  }

  const [access, userRecord] = await Promise.all([
    getEffectivePermissions(session.user.id),
    prisma.user.findUnique({
      where: { id: session.user.id },
      select: { isActive: true },
    }),
  ]);

  // Immediate deactivation check bypasses Better Auth's 5-minute cookieCache
  if (!userRecord?.isActive) {
    throw new AuthError("Unauthorized", 401);
  }

  if (!access.isStaff) {
    throw new AuthError("Forbidden. Staff access required.", 403);
  }

  return { session, userId: session.user.id, access };
}

/**
 * Ensures the caller is an authenticated super_admin or admin.
 */
export async function requireAdmin(requestHeaders?: Headers): Promise<AuthorizedContext> {
  const ctx = await requireStaff(requestHeaders);
  if (!ctx.access.isAdmin) {
    throw new AuthError("Forbidden. Administrator access required.", 403);
  }
  return ctx;
}

/**
 * Ensures the caller is an authenticated staff member with access to a specific moduleKey.
 * super_admin bypasses per-module permission checks.
 */
export async function requireModule(
  moduleKey: string,
  requestHeaders?: Headers
): Promise<AuthorizedContext> {
  const ctx = await requireStaff(requestHeaders);
  if (!ctx.access.isSuperAdmin && !ctx.access.permissions.includes(moduleKey)) {
    throw new AuthError(`Forbidden. Missing access to module "${moduleKey}".`, 403);
  }
  return ctx;
}

/**
 * Ensures the caller is an authenticated Client Portal user linked to a Client record.
 */
export async function requireClientPortal(
  requestHeaders?: Headers
): Promise<AuthorizedContext & { clientId: string }> {
  const session = await getServerSession(requestHeaders);
  if (!session) {
    throw new AuthError("Unauthorized", 401);
  }

  const [access, userRecord] = await Promise.all([
    getEffectivePermissions(session.user.id),
    prisma.user.findUnique({
      where: { id: session.user.id },
      select: { clientId: true, isActive: true },
    }),
  ]);

  if (!userRecord?.isActive) {
    throw new AuthError("Unauthorized", 401);
  }

  if (!access.isClient || !userRecord.clientId) {
    throw new AuthError("Forbidden. Client portal account required.", 403);
  }

  return {
    session,
    userId: session.user.id,
    access,
    clientId: userRecord.clientId,
  };
}
