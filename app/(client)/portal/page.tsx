import {
  diffCalendarDays,
  formatDateOnlyIso,
  getDhakaTodayIso,
  parseIsoDateOnly,
  serializeDecimal,
  toMoney,
} from "@/lib/billing/helpers";
import { prisma } from "@/lib/prisma";
import { requireClientPortal } from "@/lib/rbac";
import { PortalHomeView, type PortalHomeData } from "@/components/portal/portal-home-view";

export const dynamic = "force-dynamic";

export default async function ClientPortalHomePage() {
  const auth = await requireClientPortal();
  const todayDate = parseIsoDateOnly(getDhakaTodayIso());

  const [
    client,
    projectsRaw,
    servicesRaw,
    invoicesRaw,
    pendingProofCount,
    openTicketsCount,
    domainsRaw,
  ] = await Promise.all([
    prisma.client.findUnique({
      where: { id: auth.clientId },
      select: { companyName: true, contactPerson: true },
    }),
    prisma.project.findMany({
      where: { clientId: auth.clientId },
      orderBy: { updatedAt: "desc" },
    }),
    prisma.clientService.findMany({
      where: { clientId: auth.clientId, status: { not: "CANCELLED" } },
      include: { softwareInstance: { select: { status: true, appDomain: true } } },
      orderBy: { createdAt: "desc" },
    }),
    prisma.invoice.findMany({
      where: { clientId: auth.clientId, status: { not: "VOID" } },
      select: { totalAmount: true, paidAmount: true, currency: true, status: true },
    }),
    prisma.payment.count({
      where: { clientId: auth.clientId, verificationStatus: "PENDING" },
    }),
    prisma.ticket.count({
      where: { clientId: auth.clientId, status: { notIn: ["RESOLVED", "CLOSED"] } },
    }),
    prisma.clientDomain.findMany({
      where: { clientId: auth.clientId },
      select: { renewalDate: true },
    }),
  ]);

  const invoiceGroups = new Map<
    string,
    { currency: string; outstanding: number; paid: number; openCount: number; overdueCount: number }
  >();

  for (const inv of invoicesRaw) {
    const curr = inv.currency || "BDT";
    const entry = invoiceGroups.get(curr) ?? {
      currency: curr,
      outstanding: 0,
      paid: 0,
      openCount: 0,
      overdueCount: 0,
    };
    const total = serializeDecimal(inv.totalAmount);
    const paid = serializeDecimal(inv.paidAmount);
    const due = Math.max(0, toMoney(total - paid));
    entry.paid = toMoney(entry.paid + paid);
    entry.outstanding = toMoney(entry.outstanding + due);
    if (due > 0 && inv.status !== "DRAFT") entry.openCount += 1;
    if (inv.status === "OVERDUE") entry.overdueCount += 1;
    invoiceGroups.set(curr, entry);
  }

  const expiringDomainsCount = domainsRaw.filter((d) => {
    const days = diffCalendarDays(d.renewalDate, todayDate);
    return days >= 0 && days <= 30;
  }).length;

  const data: PortalHomeData = {
    userName: auth.session.user.name,
    companyName: client?.companyName ?? "Client Workspace",
    contactPerson: client?.contactPerson ?? null,
    projects: projectsRaw.map((p) => ({
      id: p.id,
      name: p.name,
      category: p.category,
      status: p.status,
      progress: p.progress,
      deadline: p.deadline ? formatDateOnlyIso(p.deadline) : null,
      budget: serializeDecimal(p.budget),
      currency: p.currency,
    })),
    services: servicesRaw.map((s) => ({
      id: s.id,
      name: s.name,
      billingModel: s.billingType,
      billingCycle: s.billingCycle,
      recurringAmount: serializeDecimal(s.amount),
      currency: s.currency,
      nextBillingDate: s.nextBillingDate ? formatDateOnlyIso(s.nextBillingDate) : null,
      status: s.status,
      licenseStatus: s.softwareInstance?.status ?? null,
      appDomain: s.softwareInstance?.appDomain ?? null,
    })),
    invoiceStats: Array.from(invoiceGroups.values()),
    pendingProofCount,
    openTicketsCount,
    expiringDomainsCount,
  };

  return <PortalHomeView data={data} />;
}
