import { redirect } from "next/navigation";
import { listSalarySheets } from "@/app/actions/payroll";
import { PayrollView } from "@/components/hr/payroll-view";
import { AuthError, requireModule } from "@/lib/rbac";

export const dynamic = "force-dynamic";

export default async function PayrollPage() {
  try {
    await requireModule("payroll");
  } catch (err: unknown) {
    if (err instanceof AuthError && err.status === 401) {
      redirect("/login");
    }
    redirect("/dashboard");
  }

  const res = await listSalarySheets();
  if (!res.ok) {
    redirect("/dashboard");
  }

  return <PayrollView initialData={res.data} />;
}
