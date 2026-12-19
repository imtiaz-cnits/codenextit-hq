import { redirect } from "next/navigation";
import {
  getMyProfile,
  getWorkspaceAdminSettings,
  listUsersAndRoles,
} from "@/app/actions/settings";
import { SettingsView } from "@/components/settings/settings-view";
import { AuthError, requireStaff } from "@/lib/rbac";

export const dynamic = "force-dynamic";

export default async function SettingsPage() {
  let ctx: Awaited<ReturnType<typeof requireStaff>>;
  try {
    ctx = await requireStaff();
  } catch (err: unknown) {
    if (err instanceof AuthError && err.status === 401) {
      redirect("/login");
    }
    redirect("/dashboard");
  }

  const isAdmin = ctx.access.isAdmin;
  const isSuperAdmin = ctx.access.isSuperAdmin;

  const [profileRes, adminRes, workspaceRes] = await Promise.all([
    getMyProfile(),
    isAdmin ? listUsersAndRoles() : Promise.resolve(null),
    isAdmin ? getWorkspaceAdminSettings() : Promise.resolve(null),
  ]);

  if (!profileRes.ok) {
    redirect("/dashboard");
  }

  const adminData =
    isAdmin && adminRes?.ok && workspaceRes?.ok
      ? {
          users: adminRes.data.users,
          roles: adminRes.data.roles,
          clients: adminRes.data.clients,
          workspace: workspaceRes.data,
        }
      : null;

  return (
    <SettingsView
      profile={profileRes.data}
      isAdmin={isAdmin}
      isSuperAdmin={isSuperAdmin}
      adminData={adminData}
    />
  );
}
