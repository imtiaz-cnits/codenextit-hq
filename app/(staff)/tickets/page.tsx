import { listStaffTickets } from "@/app/actions/tickets";
import { TicketsView } from "@/components/delivery/tickets-view";
import { requireModule } from "@/lib/rbac";

export const dynamic = "force-dynamic";

export default async function StaffTicketsPage() {
  await requireModule("support_tickets");
  const res = await listStaffTickets();

  if (!res.ok) {
    return (
      <div className="p-6 text-sm text-destructive">
        Failed to load support tickets: {res.error}
      </div>
    );
  }

  return <TicketsView initialData={res.data} />;
}
