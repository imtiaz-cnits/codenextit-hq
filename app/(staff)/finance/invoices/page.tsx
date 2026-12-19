import { redirect } from "next/navigation";
import { listInvoices } from "@/app/actions/invoices";
import { listPendingPayments } from "@/app/actions/payments";
import { InvoicesView } from "@/components/invoices/invoices-view";
import { serializeDecimal } from "@/lib/billing/helpers";
import { prisma } from "@/lib/prisma";
import { AuthError, requireModule } from "@/lib/rbac";

export const dynamic = "force-dynamic";

export default async function FinanceInvoicesPage() {
  try {
    await requireModule("finance_invoices");
  } catch (err: unknown) {
    if (err instanceof AuthError && err.status === 401) {
      redirect("/login");
    }
    redirect("/dashboard");
  }

  const [invoicesRes, pendingRes, clients, servicesRaw] = await Promise.all([
    listInvoices(),
    listPendingPayments(),
    prisma.client.findMany({
      where: { status: { not: "archived" } },
      orderBy: { companyName: "asc" },
      select: {
        id: true,
        name: true,
        companyName: true,
        currency: true,
      },
    }),
    prisma.clientService.findMany({
      where: { status: { not: "CANCELLED" } },
      orderBy: { name: "asc" },
      select: {
        id: true,
        clientId: true,
        name: true,
        currency: true,
        amount: true,
      },
    }),
  ]);

  const initialInvoices = invoicesRes.ok ? invoicesRes.data : [];
  const initialPendingPayments = pendingRes.ok ? pendingRes.data : [];
  const services = servicesRaw.map((s) => ({
    id: s.id,
    clientId: s.clientId,
    name: s.name,
    currency: s.currency,
    amount: serializeDecimal(s.amount),
  }));

  return (
    <InvoicesView
      initialInvoices={initialInvoices}
      initialPendingPayments={initialPendingPayments}
      clients={clients}
      services={services}
    />
  );
}
