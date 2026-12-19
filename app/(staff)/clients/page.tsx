import { redirect } from "next/navigation";
import { listClients } from "@/app/actions/clients";
import { ClientsView } from "@/components/clients/clients-view";
import { AuthError, requireModule } from "@/lib/rbac";

export const dynamic = "force-dynamic";

export default async function ClientsPage() {
  try {
    await requireModule("clients");
  } catch (err: unknown) {
    if (err instanceof AuthError && err.status === 401) {
      redirect("/login");
    }
    redirect("/dashboard");
  }

  const res = await listClients();
  const initialClients = res.ok ? res.data : [];

  return <ClientsView initialClients={initialClients} />;
}
