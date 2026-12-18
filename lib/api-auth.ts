import { NextRequest } from "next/server";
import type { User } from "@supabase/supabase-js";
import { supabaseAdmin } from "@/integrations/supabase/client.server";

interface RoleRow {
  role: string;
}

interface PermissionRow {
  module_name: string;
  is_enabled: boolean;
}

interface UntypedSelectQuery<T> {
  select: (columns: string) => {
    eq: (column: string, value: string | boolean) => UntypedFilterQuery<T>;
    in: (column: string, values: string[]) => UntypedFilterQuery<T>;
  };
}

interface UntypedFilterQuery<T> extends PromiseLike<{ data: T[] | null; error: { message: string } | null }> {
  eq: (column: string, value: string | boolean) => UntypedFilterQuery<T>;
  in: (column: string, values: string[]) => UntypedFilterQuery<T>;
}

function fromUntypedTable<T>(table: string): UntypedSelectQuery<T> {
  const client = supabaseAdmin as unknown as {
    from: (tableName: string) => UntypedSelectQuery<T>;
  };
  return client.from(table);
}

/**
 * Authenticates the caller using the Bearer JWT token in the Authorization header.
 */
export async function getAuthUser(req: NextRequest): Promise<User | null> {
  const authHeader = req.headers.get("Authorization");
  const token = authHeader?.startsWith("Bearer ") ? authHeader.substring(7).trim() : null;
  if (!token) return null;

  try {
    const { data: { user }, error } = await supabaseAdmin.auth.getUser(token);
    if (error || !user) return null;
    return user;
  } catch (err) {
    console.error("Auth error:", err);
    return null;
  }
}

/**
 * Returns all role names assigned to a user.
 */
export async function getUserRoles(userId: string): Promise<string[]> {
  const { data, error } = await fromUntypedTable<RoleRow>("user_roles")
    .select("role")
    .eq("user_id", userId);

  if (error || !data) return [];
  return data.map((row) => row.role);
}

/**
 * Returns true if the user has at least one non-client staff role.
 */
export async function checkIsStaff(userId: string): Promise<boolean> {
  const roles = await getUserRoles(userId);
  return roles.length > 0 && roles.some((role) => role !== "client");
}

/**
 * Returns true if the user has super_admin or admin role.
 */
export async function checkIsAdmin(userId: string): Promise<boolean> {
  const roles = await getUserRoles(userId);
  return roles.some((role) => role === "super_admin" || role === "admin");
}

/**
 * Checks granular RBAC access for a specific module key.
 * super_admin always has access; explicit user_permissions overrides (true/false)
 * take precedence over role_permissions.
 */
export async function checkModuleAccess(userId: string, moduleName: string): Promise<boolean> {
  const [roles, userPermRes] = await Promise.all([
    getUserRoles(userId),
    fromUntypedTable<PermissionRow>("user_permissions")
      .select("module_name, is_enabled")
      .eq("user_id", userId)
      .eq("module_name", moduleName),
  ]);

  if (roles.length === 0 || !roles.some((role) => role !== "client")) {
    return false;
  }

  if (roles.includes("super_admin")) {
    return true;
  }

  const userOverride = userPermRes.data?.[0];
  if (userOverride) {
    return Boolean(userOverride.is_enabled);
  }

  const { data: rolePerms } = await fromUntypedTable<PermissionRow>("role_permissions")
    .select("module_name, is_enabled")
    .in("role", roles)
    .eq("module_name", moduleName)
    .eq("is_enabled", true);

  return Boolean(rolePerms && rolePerms.length > 0);
}
