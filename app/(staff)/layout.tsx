import { redirect } from "next/navigation";
import type { AuthMeResponse } from "../../lib/auth-types";
import { prisma } from "../../lib/prisma";
import { getEffectivePermissions, getServerSession } from "../../lib/rbac";
import { SidebarProvider } from "../../components/ui/sidebar";
import { StaffSidebar } from "../../components/layout/StaffSidebar";
import { StaffHeader } from "../../components/layout/StaffHeader";
import { StaffGuard } from "../../components/layout/StaffGuard";
import { QuickActionFab } from "../../components/layout/quick-action-fab";

export const dynamic = "force-dynamic";

async function resolveStaffLayoutAuth(): Promise<AuthMeResponse> {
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

  if (access.isClient && !access.isStaff) {
    redirect("/portal");
  }

  if (!access.isStaff) {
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

export default async function StaffLayout({ children }: { children: React.ReactNode }) {
  const initialAuth = await resolveStaffLayoutAuth();

  return (
    <StaffGuard initialAuth={initialAuth}>
      <SidebarProvider>
        <div className="flex min-h-screen w-full bg-background">
          <StaffSidebar initialAuth={initialAuth} />
          <div className="flex flex-1 flex-col min-w-0">
            <StaffHeader initialAuth={initialAuth} />
            <main className="flex-1 overflow-x-clip">
              <div className="a4-print-shell w-full p-5">
                {children}
              </div>
            </main>
          </div>
        </div>
        <QuickActionFab initialAuth={initialAuth} />
      </SidebarProvider>
    </StaffGuard>
  );
}
