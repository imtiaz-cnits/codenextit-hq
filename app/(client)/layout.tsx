import { redirect } from "next/navigation";
import type { AuthMeResponse } from "../../lib/auth-types";
import { prisma } from "../../lib/prisma";
import { getEffectivePermissions, getServerSession } from "../../lib/rbac";
import { AppShell } from "../../components/shell/app-shell";

export const dynamic = "force-dynamic";

async function resolveClientLayoutAuth(): Promise<AuthMeResponse> {
  const session = await getServerSession();
  if (!session) {
    redirect("/login");
  }

  const [access, dbUser] = await Promise.all([
    getEffectivePermissions(session.user.id),
    prisma.user.findUnique({
      where: { id: session.user.id },
      select: {
        id: true,
        name: true,
        email: true,
        image: true,
        designation: true,
        isActive: true,
        clientId: true,
      },
    }),
  ]);

  if (!dbUser || !dbUser.isActive) {
    redirect("/login?reason=unauthorized");
  }

  if (!access.isClient) {
    if (access.isStaff) {
      redirect("/dashboard");
    }
    redirect("/login?reason=unauthorized");
  }

  return {
    user: {
      id: dbUser.id,
      name: dbUser.name,
      email: dbUser.email,
      image: dbUser.image,
      designation: dbUser.designation,
      isActive: dbUser.isActive,
      clientId: dbUser.clientId,
    },
    roles: access.roles,
    permissions: access.permissions,
    isStaff: access.isStaff,
    isAdmin: access.isAdmin,
    isSuperAdmin: access.isSuperAdmin,
    isClient: access.isClient,
    clientId: dbUser.clientId,
  };
}

export default async function ClientLayout({ children }: { children: React.ReactNode }) {
  const initialAuth = await resolveClientLayoutAuth();

  return (
    <AppShell variant="client" initialAuth={initialAuth}>
      {children}
    </AppShell>
  );
}
