import { redirect } from "next/navigation";
import { listLeaveRequests } from "@/app/actions/leave";
import { LeaveView } from "@/components/hr/leave-view";
import { AuthError, requireModule } from "@/lib/rbac";

export const dynamic = "force-dynamic";

export default async function LeavePage() {
  try {
    await requireModule("leave");
  } catch (err: unknown) {
    if (err instanceof AuthError && err.status === 401) {
      redirect("/login");
    }
    redirect("/dashboard");
  }

  const res = await listLeaveRequests();
  const initialData = res.ok
    ? res.data
    : {
        isAdmin: false,
        currentEmployeeId: null,
        leaves: [],
        teamApprovedCalendar: [],
        employees: [],
      };

  return <LeaveView initialData={initialData} />;
}
