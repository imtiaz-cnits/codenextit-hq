import { redirect } from "next/navigation";
import { listLeads } from "@/app/actions/leads";
import { LeadsView } from "@/components/crm/leads-view";
import { AuthError, requireModule } from "@/lib/rbac";

export const dynamic = "force-dynamic";

export default async function LeadsPage() {
  try {
    await requireModule("leads_pipeline");
  } catch (err: unknown) {
    if (err instanceof AuthError && err.status === 401) {
      redirect("/login");
    }
    redirect("/dashboard");
  }

  const leadsRes = await listLeads();
  return <LeadsView initialLeads={leadsRes.ok ? leadsRes.data : []} />;
}
