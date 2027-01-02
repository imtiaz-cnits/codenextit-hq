import { redirect } from "next/navigation";
import {
  listInvoices,
  type InvoiceLineItemSuggestion,
} from "@/app/actions/invoices";
import { listPendingPayments } from "@/app/actions/payments";
import { InvoicesView } from "@/components/invoices/invoices-view";
import { formatDateOnlyIso, serializeDecimal } from "@/lib/billing/helpers";
import type { WorkspaceBrandingInfo } from "@/lib/invoice-templates";
import { prisma } from "@/lib/prisma";
import { AuthError, requireModule } from "@/lib/rbac";

export const dynamic = "force-dynamic";

interface FinanceInvoicesPageProps {
  searchParams: Promise<{ serviceId?: string }>;
}

export default async function FinanceInvoicesPage({
  searchParams,
}: FinanceInvoicesPageProps) {
  try {
    await requireModule("finance_invoices");
  } catch (err: unknown) {
    if (err instanceof AuthError && err.status === 401) {
      redirect("/login");
    }
    redirect("/dashboard");
  }

  const [resolvedSearch, invoicesRes, pendingRes, clients, servicesRaw, recentItemsRaw, ws] =
    await Promise.all([
      searchParams,
      listInvoices(),
      listPendingPayments(),
      prisma.client.findMany({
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
          billingType: true,
          billingCycle: true,
          nextBillingDate: true,
          softwareInstance: { select: { status: true } },
        },
      }),
      prisma.invoiceItem.findMany({
        take: 40,
        orderBy: { invoice: { createdAt: "desc" } },
        select: {
          description: true,
          unitPrice: true,
          invoice: { select: { currency: true } },
        },
      }),
      prisma.workspaceSetting.findUnique({
        where: { singletonKey: "default" },
        select: {
          companyName: true,
          tagline: true,
          website: true,
          email: true,
          phone: true,
          address: true,
          logoUrl: true,
        },
      }),
    ]);

  const branding: WorkspaceBrandingInfo = {
    companyName: ws?.companyName || "CodeNext IT",
    tagline: ws?.tagline?.trim() || "Open New Door of Possibilities",
    website: ws?.website?.trim() || "www.codenextit.com",
    email: ws?.email?.trim() || "codenextit@gmail.com",
    phone: ws?.phone?.trim() || "+880 1788 428 280 , +880 1300 793 313",
    address:
      ws?.address?.trim() || "4th Floor, Hazi Akbar Ali Super Market, A. Hamid Rd, Pabna",
    logoUrl: ws?.logoUrl || null,
  };

  const initialInvoices = invoicesRes.ok ? invoicesRes.data : [];
  const initialPendingPayments = pendingRes.ok ? pendingRes.data : [];
  const services = servicesRaw.map((s) => ({
    id: s.id,
    clientId: s.clientId,
    name: s.name,
    currency: s.currency,
    amount: serializeDecimal(s.amount),
    billingType: s.billingType,
    billingCycle: s.billingCycle,
    nextBillingDate: s.nextBillingDate ? formatDateOnlyIso(s.nextBillingDate) : null,
    licenseStatus: s.softwareInstance?.status ?? null,
  }));

  const seenDescriptions = new Set<string>();
  const lineItemSuggestions: InvoiceLineItemSuggestion[] = [];
  for (const svc of services) {
    const key = svc.name.trim().toLowerCase();
    if (!key || seenDescriptions.has(key)) continue;
    seenDescriptions.add(key);
    lineItemSuggestions.push({
      description: svc.name.trim(),
      unitPrice: svc.amount,
      currency: svc.currency,
      source: "service",
    });
  }
  for (const it of recentItemsRaw) {
    const key = it.description.trim().toLowerCase();
    if (!key || seenDescriptions.has(key)) continue;
    seenDescriptions.add(key);
    lineItemSuggestions.push({
      description: it.description.trim(),
      unitPrice: serializeDecimal(it.unitPrice),
      currency: it.invoice.currency,
      source: "history",
    });
  }

  return (
    <InvoicesView
      initialInvoices={initialInvoices}
      initialPendingPayments={initialPendingPayments}
      clients={clients}
      services={services}
      lineItemSuggestions={lineItemSuggestions}
      branding={branding}
      initialServiceFilter={resolvedSearch.serviceId?.trim() || null}
    />
  );
}
