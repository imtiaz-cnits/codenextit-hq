"use server";

import { prisma } from "@/lib/prisma";
import { AuthError, getEffectivePermissions, getServerSession } from "@/lib/rbac";
import { formatDateOnlyIso, getDhakaTodayIso, serializeDecimal } from "@/lib/billing/helpers";
import { handleActionError, ok, type ActionResult } from "./_result";

export type EmergencyAlertCategory =
  | "invoice"
  | "service"
  | "license"
  | "project"
  | "domain"
  | "reminder"
  | "agreement";

export interface EmergencyAlertItem {
  id: string;
  category: EmergencyAlertCategory;
  title: string;
  subtitle: string;
  dueDate: string | null;
  daysLeft: number; // < 0 overdue, 0 today, 1..7 upcoming
  amount: number | null;
  currency: string;
  href: string;
  urgency: "overdue" | "today" | "soon";
}

export interface EmergencyAlertsPayload {
  alerts: EmergencyAlertItem[];
  overdueCount: number;
  soonCount: number;
}

function diffDaysFromToday(dateIso: string, todayIso: string): number {
  const targetMs = Date.parse(`${dateIso}T00:00:00.000Z`);
  const todayMs = Date.parse(`${todayIso}T00:00:00.000Z`);
  if (Number.isNaN(targetMs) || Number.isNaN(todayMs)) return 0;
  return Math.round((targetMs - todayMs) / 86400000);
}

function toUrgency(daysLeft: number): "overdue" | "today" | "soon" {
  if (daysLeft < 0) return "overdue";
  if (daysLeft === 0) return "today";
  return "soon";
}

export async function getEmergencyAlerts(): Promise<ActionResult<EmergencyAlertsPayload>> {
  try {
    const session = await getServerSession();
    if (!session) throw new AuthError("Unauthorized", 401);

    const access = await getEffectivePermissions(session.user.id);
    if (!access.isStaff) {
      return ok({ alerts: [], overdueCount: 0, soonCount: 0 });
    }

    const canAccess = (mod: string) =>
      access.isSuperAdmin || access.isAdmin || access.permissions.includes(mod);

    const todayIso = getDhakaTodayIso();
    const todayUtc = new Date(`${todayIso}T00:00:00.000Z`);
    const sevenDaysOut = new Date(todayUtc.getTime() + 7 * 86400000);

    const [
      invoices,
      services,
      licenses,
      projects,
      domains,
      reminders,
      agreements,
    ] = await Promise.all([
      canAccess("finance_invoices")
        ? prisma.invoice.findMany({
            where: {
              status: { in: ["SENT", "PARTIAL", "OVERDUE"] },
              dueDate: { lte: sevenDaysOut },
            },
            orderBy: { dueDate: "asc" },
            take: 15,
            select: {
              id: true,
              invoiceNumber: true,
              title: true,
              totalAmount: true,
              paidAmount: true,
              currency: true,
              dueDate: true,
              client: { select: { companyName: true, name: true } },
            },
          })
        : Promise.resolve([]),
      canAccess("billing_services")
        ? prisma.clientService.findMany({
            where: {
              status: "ACTIVE",
              nextBillingDate: { not: null, lte: sevenDaysOut },
            },
            orderBy: { nextBillingDate: "asc" },
            take: 15,
            select: {
              id: true,
              name: true,
              amount: true,
              currency: true,
              nextBillingDate: true,
              client: { select: { companyName: true, name: true } },
            },
          })
        : Promise.resolve([]),
      canAccess("billing_licenses")
        ? prisma.softwareInstance.findMany({
            where: {
              status: { in: ["WARNING", "GRACE", "SUSPENDED"] },
            },
            orderBy: { updatedAt: "desc" },
            take: 15,
            select: {
              id: true,
              appName: true,
              appDomain: true,
              status: true,
              manualOverrideUntil: true,
              service: {
                select: {
                  client: { select: { companyName: true, name: true } },
                },
              },
            },
          })
        : Promise.resolve([]),
      canAccess("projects")
        ? prisma.project.findMany({
            where: {
              status: { in: ["PLANNING", "ACTIVE"] },
              deadline: { not: null, lte: sevenDaysOut },
            },
            orderBy: { deadline: "asc" },
            take: 15,
            select: {
              id: true,
              name: true,
              deadline: true,
              budget: true,
              currency: true,
              client: { select: { companyName: true, name: true } },
            },
          })
        : Promise.resolve([]),
      canAccess("domain_tracker")
        ? prisma.clientDomain.findMany({
            where: { renewalDate: { lte: sevenDaysOut } },
            orderBy: { renewalDate: "asc" },
            take: 15,
            select: {
              id: true,
              domainName: true,
              renewalDate: true,
              price: true,
              currency: true,
              client: { select: { companyName: true, name: true } },
            },
          })
        : Promise.resolve([]),
      canAccess("reminders_renewals")
        ? prisma.recurringReminder.findMany({
            where: { dueDate: { lte: sevenDaysOut } },
            orderBy: { dueDate: "asc" },
            take: 15,
            select: {
              id: true,
              name: true,
              provider: true,
              dueDate: true,
              cost: true,
              currency: true,
              client: { select: { companyName: true, name: true } },
            },
          })
        : Promise.resolve([]),
      canAccess("agreements")
        ? prisma.agreement.findMany({
            where: {
              status: "ACTIVE",
              endDate: { not: null, lte: sevenDaysOut },
            },
            orderBy: { endDate: "asc" },
            take: 10,
            select: {
              id: true,
              title: true,
              endDate: true,
              client: { select: { companyName: true, name: true } },
            },
          })
        : Promise.resolve([]),
    ]);

    const alerts: EmergencyAlertItem[] = [];

    for (const inv of invoices) {
      const dueIso = formatDateOnlyIso(inv.dueDate);
      const daysLeft = diffDaysFromToday(dueIso, todayIso);
      const balance = Math.max(
        0,
        serializeDecimal(inv.totalAmount) - serializeDecimal(inv.paidAmount)
      );
      alerts.push({
        id: `inv-${inv.id}`,
        category: "invoice",
        title: `${inv.invoiceNumber} — ${inv.client.companyName || inv.client.name}`,
        subtitle: inv.title,
        dueDate: dueIso,
        daysLeft,
        amount: balance,
        currency: inv.currency,
        href: `/finance/invoices/${inv.id}/print`,
        urgency: toUrgency(daysLeft),
      });
    }

    for (const svc of services) {
      if (!svc.nextBillingDate) continue;
      const dueIso = formatDateOnlyIso(svc.nextBillingDate);
      const daysLeft = diffDaysFromToday(dueIso, todayIso);
      alerts.push({
        id: `svc-${svc.id}`,
        category: "service",
        title: svc.name,
        subtitle: `${svc.client.companyName || svc.client.name} · Billing Due`,
        dueDate: dueIso,
        daysLeft,
        amount: serializeDecimal(svc.amount),
        currency: svc.currency,
        href: "/billing/services",
        urgency: toUrgency(daysLeft),
      });
    }

    for (const lic of licenses) {
      const dueIso = lic.manualOverrideUntil
        ? formatDateOnlyIso(lic.manualOverrideUntil)
        : null;
      const daysLeft = dueIso
        ? diffDaysFromToday(dueIso, todayIso)
        : lic.status === "SUSPENDED"
          ? -1
          : 0;
      alerts.push({
        id: `lic-${lic.id}`,
        category: "license",
        title: `${lic.appName} (${lic.status})`,
        subtitle: `${lic.service.client.companyName || lic.service.client.name} · ${lic.appDomain}`,
        dueDate: dueIso,
        daysLeft,
        amount: null,
        currency: "BDT",
        href: "/billing/licenses",
        urgency: lic.status === "SUSPENDED" ? "overdue" : toUrgency(daysLeft),
      });
    }

    for (const p of projects) {
      if (!p.deadline) continue;
      const dueIso = formatDateOnlyIso(p.deadline);
      const daysLeft = diffDaysFromToday(dueIso, todayIso);
      alerts.push({
        id: `prj-${p.id}`,
        category: "project",
        title: p.name,
        subtitle: `${p.client ? p.client.companyName || p.client.name : "Internal"} · Deadline`,
        dueDate: dueIso,
        daysLeft,
        amount: serializeDecimal(p.budget) || null,
        currency: p.currency,
        href: "/projects",
        urgency: toUrgency(daysLeft),
      });
    }

    for (const d of domains) {
      const dueIso = formatDateOnlyIso(d.renewalDate);
      const daysLeft = diffDaysFromToday(dueIso, todayIso);
      alerts.push({
        id: `dom-${d.id}`,
        category: "domain",
        title: d.domainName,
        subtitle: `${d.client ? d.client.companyName || d.client.name : "Internal"} · Domain Renewal`,
        dueDate: dueIso,
        daysLeft,
        amount: d.price !== null ? serializeDecimal(d.price) : null,
        currency: d.currency,
        href: "/domains",
        urgency: toUrgency(daysLeft),
      });
    }

    for (const r of reminders) {
      const dueIso = formatDateOnlyIso(r.dueDate);
      const daysLeft = diffDaysFromToday(dueIso, todayIso);
      alerts.push({
        id: `rem-${r.id}`,
        category: "reminder",
        title: r.name,
        subtitle: `${r.provider || r.client?.companyName || "Internal"} · Renewal`,
        dueDate: dueIso,
        daysLeft,
        amount: serializeDecimal(r.cost),
        currency: r.currency,
        href: "/reminders",
        urgency: toUrgency(daysLeft),
      });
    }

    for (const a of agreements) {
      if (!a.endDate) continue;
      const dueIso = formatDateOnlyIso(a.endDate);
      const daysLeft = diffDaysFromToday(dueIso, todayIso);
      alerts.push({
        id: `agr-${a.id}`,
        category: "agreement",
        title: a.title,
        subtitle: `${a.client.companyName || a.client.name} · Contract Ending`,
        dueDate: dueIso,
        daysLeft,
        amount: null,
        currency: "BDT",
        href: "/crm/agreements",
        urgency: toUrgency(daysLeft),
      });
    }

    alerts.sort((a, b) => a.daysLeft - b.daysLeft);

    const overdueCount = alerts.filter((a) => a.daysLeft < 0).length;
    const soonCount = alerts.filter((a) => a.daysLeft >= 0).length;

    return ok({ alerts, overdueCount, soonCount });
  } catch (err: unknown) {
    return handleActionError(err, "Failed to load emergency alerts");
  }
}
