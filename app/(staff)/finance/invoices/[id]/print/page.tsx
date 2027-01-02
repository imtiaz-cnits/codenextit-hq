import { notFound, redirect } from "next/navigation";
import { getInvoiceDetail, listDueInvoicesForStudio } from "@/app/actions/invoices";
import {
  InvoiceA4Studio,
  type StudioBillingServiceOption,
  type StudioClientOption,
  type StudioClientWorkItem,
} from "@/components/invoices/studio/invoice-a4-studio";
import { formatDateOnlyIso } from "@/lib/billing/helpers";
import type { WorkspaceBrandingInfo } from "@/lib/invoice-templates";
import { prisma } from "@/lib/prisma";
import { AuthError, requireModule } from "@/lib/rbac";

export const dynamic = "force-dynamic";

interface InvoicePrintPageProps {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ template?: string; pay?: string }>;
}

export default async function InvoicePrintPage({
  params,
  searchParams,
}: InvoicePrintPageProps) {
  try {
    await requireModule("finance_invoices");
  } catch (err: unknown) {
    if (err instanceof AuthError && err.status === 401) {
      redirect("/login");
    }
    redirect("/dashboard");
  }

  const [{ id }, resolvedSearch] = await Promise.all([params, searchParams]);

  const [detailRes, dueInvoices, clientsRaw, servicesRaw, projectsRaw, invoicesRaw, ws] =
    await Promise.all([
      getInvoiceDetail(id),
      listDueInvoicesForStudio(),
      prisma.client.findMany({
        orderBy: { companyName: "asc" },
        select: {
          id: true,
          name: true,
          companyName: true,
          email: true,
          phone: true,
          address: true,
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
          billingType: true,
          billingCycle: true,
          amount: true,
          nextBillingDate: true,
        },
      }),
      prisma.project.findMany({
        orderBy: { createdAt: "desc" },
        select: {
          id: true,
          clientId: true,
          name: true,
          category: true,
          status: true,
          budget: true,
          currency: true,
        },
      }),
      prisma.invoice.findMany({
        orderBy: { createdAt: "desc" },
        select: {
          id: true,
          clientId: true,
          invoiceNumber: true,
          title: true,
          totalAmount: true,
          paidAmount: true,
          currency: true,
          status: true,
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

  if (!detailRes.ok) {
    notFound();
  }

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

  const studioClients: StudioClientOption[] = clientsRaw.map((c) => ({
    id: c.id,
    name: c.name,
    companyName: c.companyName,
    email: c.email,
    phone: c.phone,
    address: c.address,
    currency: c.currency,
  }));

  const clientWorkItems: StudioClientWorkItem[] = [
    ...invoicesRaw.map((inv) => {
      const due = Math.max(0, Number(inv.totalAmount) - Number(inv.paidAmount));
      return {
        id: inv.id,
        clientId: inv.clientId,
        kind: "invoice" as const,
        label: inv.invoiceNumber,
        badge:
          due > 0
            ? `${inv.currency} ${due.toLocaleString()} due`
            : `${inv.currency} ${Number(inv.totalAmount).toLocaleString()} · ${inv.status}`,
        currency: inv.currency,
        amount: Number(inv.totalAmount),
      };
    }),
    ...projectsRaw
      .filter((p): p is typeof p & { clientId: string } => Boolean(p.clientId))
      .map((p) => ({
        id: p.id,
        clientId: p.clientId,
        kind: "project" as const,
        label: p.name,
        badge: p.category.replace(/_/g, " "),
        currency: p.currency,
        amount: p.budget !== null ? Number(p.budget) : null,
      })),
  ];

  const billingServices: StudioBillingServiceOption[] = servicesRaw.map((s) => ({
    id: s.id,
    clientId: s.clientId,
    name: s.name,
    billingType: s.billingType,
    billingCycle: s.billingCycle,
    amount: Number(s.amount),
    nextBillingDate: s.nextBillingDate ? formatDateOnlyIso(s.nextBillingDate) : null,
  }));

  return (
    <InvoiceA4Studio
      detail={detailRes.data}
      branding={branding}
      dueInvoices={dueInvoices}
      studioClients={studioClients}
      clientWorkItems={clientWorkItems}
      billingServices={billingServices}
      initialTemplate={resolvedSearch.template ?? null}
      autoOpenPayment={resolvedSearch.pay === "1"}
    />
  );
}
