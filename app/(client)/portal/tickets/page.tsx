import { listPortalTickets } from "@/app/actions/tickets";
import { PortalTicketsView } from "@/components/portal/portal-tickets-view";
import { requireClientPortal } from "@/lib/rbac";

export const dynamic = "force-dynamic";

export default async function PortalTicketsPage() {
  await requireClientPortal();
  const res = await listPortalTickets();

  if (!res.ok) {
    return (
      <div className="p-6 text-sm text-destructive">
        Failed to load support tickets: {res.error}
      </div>
    );
  }

  return <PortalTicketsView initialData={res.data} />;
}
