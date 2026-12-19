import { redirect } from "next/navigation";
import { listEmployees } from "@/app/actions/team";
import { TeamView } from "@/components/hr/team-view";
import { AuthError, requireModule } from "@/lib/rbac";

export const dynamic = "force-dynamic";

export default async function TeamPage() {
  try {
    await requireModule("team");
  } catch (err: unknown) {
    if (err instanceof AuthError && err.status === 401) {
      redirect("/login");
    }
    redirect("/dashboard");
  }

  const res = await listEmployees();
  const initialData = res.ok
    ? res.data
    : {
        employees: [],
        isAdmin: false,
        isSuperAdmin: false,
        departments: [],
        availableUsers: [],
        allRoles: [],
      };

  return <TeamView initialData={initialData} />;
}
