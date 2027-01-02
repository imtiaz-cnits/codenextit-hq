import { redirect } from "next/navigation";
import { getAttendanceDashboard } from "@/app/actions/attendance";
import { AttendanceView } from "@/components/hr/attendance-view";
import { AuthError, requireModule } from "@/lib/rbac";

export const dynamic = "force-dynamic";

export default async function AttendancePage() {
  try {
    await requireModule("attendance");
  } catch (err: unknown) {
    if (err instanceof AuthError && err.status === 401) {
      redirect("/login");
    }
    redirect("/dashboard");
  }

  const res = await getAttendanceDashboard();
  if (!res.ok) {
    redirect("/dashboard");
  }

  return <AttendanceView initialData={res.data} />;
}
