import { redirect } from "next/navigation";
import { prisma } from "../lib/prisma";
import { getEffectivePermissions, getServerSession } from "../lib/rbac";

export const dynamic = "force-dynamic";

export default async function Home() {
  const session = await getServerSession();
  if (!session) {
    redirect("/login");
  }

  const [access, dbUser] = await Promise.all([
    getEffectivePermissions(session.user.id),
    prisma.user.findUnique({
      where: { id: session.user.id },
      select: { isActive: true },
    }),
  ]);

  if (!dbUser?.isActive) {
    redirect("/login?reason=unauthorized");
  }

  if (access.isStaff) {
    redirect("/dashboard");
  }

  if (access.isClient) {
    redirect("/portal");
  }

  redirect("/login?reason=unauthorized");
}
