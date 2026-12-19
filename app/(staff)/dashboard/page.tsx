import { redirect } from "next/navigation";
import { getDailyInspiration } from "../../../lib/daily-inspiration";
import { toLocalDateString } from "../../../lib/format";
import { prisma } from "../../../lib/prisma";
import { AuthError, requireStaff } from "../../../lib/rbac";
import {
  DashboardView,
  type DashboardAttendanceRow,
  type DashboardEmployeeItem,
  type DashboardHolidayGroup,
  type DashboardHolidayRow,
  type DashboardInvoiceRow,
  type DashboardLeaveRow,
  type DashboardPendingPaymentRow,
  type DashboardRenewalItem,
} from "./dashboard-view";

export const dynamic = "force-dynamic";

function toIsoDateOnly(date: Date): string {
  return date.toISOString().split("T")[0];
}

function diffDaysFromIso(targetIso: string, todayIso: string): number {
  const targetMs = Date.parse(`${targetIso}T00:00:00.000Z`);
  const todayMs = Date.parse(`${todayIso}T00:00:00.000Z`);
  return Math.round((targetMs - todayMs) / (1000 * 60 * 60 * 24));
}

function getDhakaWeekStartIso(todayIso: string): string {
  const todayUtc = new Date(`${todayIso}T00:00:00.000Z`);
  const dayOfWeek = todayUtc.getUTCDay(); // 0=Sun..6=Sat
  const daysSinceSat = (dayOfWeek + 1) % 7;
  const satMs = todayUtc.getTime() - daysSinceSat * 24 * 60 * 60 * 1000;
  return new Date(satMs).toISOString().split("T")[0];
}

function buildHolidayGroups(
  holidays: Array<{ date: Date; name: string }>
): DashboardHolidayGroup[] {
  const stripDayLabel = (name: string) =>
    name.replace(/\s*\(Day\s+\d+\/\d+\)\s*$/i, "").trim();

  const groups: DashboardHolidayGroup[] = [];
  const sorted = [...holidays].sort((a, b) => a.date.getTime() - b.date.getTime());

  for (const h of sorted) {
    const iso = toIsoDateOnly(h.date);
    const baseName = stripDayLabel(h.name);
    const existing = groups.find((g) => g.baseName === baseName);
    if (existing) {
      existing.days.push({ date: iso, name: h.name });
    } else {
      groups.push({
        baseName,
        days: [{ date: iso, name: h.name }],
        firstDate: iso,
        lastDate: iso,
      });
    }
  }

  for (const g of groups) {
    g.firstDate = g.days[0].date;
    g.lastDate = g.days[g.days.length - 1].date;
  }

  return groups;
}

export default async function DashboardPage() {
  let ctx: Awaited<ReturnType<typeof requireStaff>>;
  try {
    ctx = await requireStaff();
  } catch (err: unknown) {
    if (err instanceof AuthError && err.status === 403) {
      redirect("/login?reason=unauthorized");
    }
    redirect("/login");
  }

  const hasPerm = (moduleKey: string): boolean =>
    ctx.access.isSuperAdmin || ctx.access.permissions.includes(moduleKey);

  const isSuperAdmin = ctx.access.isSuperAdmin;
  const canViewFinance =
    ctx.access.isAdmin || hasPerm("finance_invoices") || hasPerm("billing_services");
  const canViewLeads = ctx.access.isAdmin || hasPerm("leads_pipeline");
  const canViewClients = ctx.access.isAdmin || hasPerm("clients");
  const canViewServices = ctx.access.isAdmin || hasPerm("billing_services");
  const canViewLicenses = ctx.access.isAdmin || hasPerm("billing_licenses");
  const canViewProjects = ctx.access.isAdmin || hasPerm("projects");
  const canViewRenewals =
    ctx.access.isAdmin || hasPerm("domain_tracker") || hasPerm("reminders_renewals");

  const todayIso = toLocalDateString(new Date());
  const weekStartIso = getDhakaWeekStartIso(todayIso);
  const currentYear = Number.parseInt(todayIso.slice(0, 4), 10);
  const yearStartUtc = new Date(`${currentYear}-01-01T00:00:00.000Z`);
  const yearEndUtc = new Date(`${currentYear}-12-31T00:00:00.000Z`);
  const todayUtc = new Date(`${todayIso}T00:00:00.000Z`);
  const weekStartUtc = new Date(`${weekStartIso}T00:00:00.000Z`);
  const thirtyDaysOut = new Date(todayUtc.getTime() + 30 * 24 * 60 * 60 * 1000);
  const sixtyDaysOut = new Date(todayUtc.getTime() + 60 * 24 * 60 * 60 * 1000);

  const [
    userRecord,
    workspaceSetting,
    activeClients,
    paidInvoicesBdt,
    paidInvoicesUsd,
    activeServices,
    activeLicenses,
    alertLicenses,
    openInvoicesAgg,
    overdueInvoicesCount,
    pendingPaymentsAgg,
    activeProjectsList,
    myTasksRaw,
    employeesRaw,
    weekAttendanceRaw,
    yearLeavesRaw,
    upcomingDomains,
    upcomingReminders,
    recentInvoicesRaw,
    pendingPaymentsRaw,
    holidaysRaw,
  ] = await Promise.all([
    prisma.user.findUnique({
      where: { id: ctx.userId },
      select: { name: true, email: true },
    }),
    prisma.workspaceSetting.findUnique({
      where: { singletonKey: "default" },
      select: { officeStart: true, officeEnd: true, weekendDay: true },
    }),
    canViewClients
      ? prisma.client.count({ where: { status: { not: "ARCHIVED" } } })
      : Promise.resolve(0),
    canViewFinance
      ? prisma.invoice.aggregate({
          where: { currency: "BDT", status: "PAID" },
          _sum: { paidAmount: true },
        })
      : Promise.resolve({ _sum: { paidAmount: null } }),
    canViewFinance
      ? prisma.invoice.aggregate({
          where: { currency: "USD", status: "PAID" },
          _sum: { paidAmount: true },
        })
      : Promise.resolve({ _sum: { paidAmount: null } }),
    canViewServices
      ? prisma.clientService.count({ where: { status: "ACTIVE" } })
      : Promise.resolve(0),
    canViewLicenses
      ? prisma.softwareInstance.count({ where: { status: "ACTIVE" } })
      : Promise.resolve(0),
    canViewLicenses
      ? prisma.softwareInstance.count({
          where: { status: { in: ["WARNING", "GRACE", "SUSPENDED"] } },
        })
      : Promise.resolve(0),
    canViewFinance
      ? prisma.invoice.aggregate({
          where: { status: { in: ["SENT", "PARTIAL", "OVERDUE"] } },
          _count: { _all: true },
          _sum: { totalAmount: true, paidAmount: true },
        })
      : Promise.resolve({
          _count: { _all: 0 },
          _sum: { totalAmount: null, paidAmount: null },
        }),
    canViewFinance
      ? prisma.invoice.count({ where: { status: "OVERDUE" } })
      : Promise.resolve(0),
    canViewFinance
      ? prisma.payment.aggregate({
          where: { verificationStatus: "PENDING" },
          _count: { _all: true },
          _sum: { amount: true },
        })
      : Promise.resolve({
          _count: { _all: 0 },
          _sum: { amount: null },
        }),
    canViewProjects
      ? prisma.project.findMany({
          where: { status: { in: ["PLANNING", "ACTIVE"] } },
          select: { id: true, teamMembers: true },
        })
      : Promise.resolve([]),
    prisma.task.findMany({
      where: { assigneeId: ctx.userId, status: { not: "DONE" } },
      select: { id: true, dueDate: true },
    }),
    prisma.employee.findMany({
      where: isSuperAdmin
        ? { status: { notIn: ["DISABLED", "TERMINATED"] } }
        : { userId: ctx.userId, status: { notIn: ["DISABLED", "TERMINATED"] } },
      orderBy: { fullName: "asc" },
      select: {
        id: true,
        userId: true,
        fullName: true,
        designation: true,
        department: true,
        officeStart: true,
      },
    }),
    prisma.attendanceLog.findMany({
      where: {
        date: { gte: weekStartUtc, lte: todayUtc },
        ...(isSuperAdmin ? {} : { employee: { userId: ctx.userId } }),
      },
      select: {
        id: true,
        employeeId: true,
        date: true,
        clockIn: true,
        clockOut: true,
      },
    }),
    prisma.leaveRequest.findMany({
      where: {
        status: "APPROVED",
        fromDate: { lte: yearEndUtc },
        toDate: { gte: yearStartUtc },
        ...(isSuperAdmin ? {} : { employee: { userId: ctx.userId } }),
      },
      select: {
        id: true,
        employeeId: true,
        fromDate: true,
        toDate: true,
        isHalfDay: true,
      },
    }),
    canViewRenewals
      ? prisma.clientDomain.findMany({
          where: { renewalDate: { lte: thirtyDaysOut } },
          orderBy: { renewalDate: "asc" },
          take: 10,
          select: {
            id: true,
            domainName: true,
            renewalDate: true,
            price: true,
            currency: true,
            client: { select: { companyName: true } },
          },
        })
      : Promise.resolve([]),
    canViewRenewals
      ? prisma.recurringReminder.findMany({
          where: { dueDate: { lte: thirtyDaysOut } },
          orderBy: { dueDate: "asc" },
          take: 10,
          select: {
            id: true,
            name: true,
            category: true,
            dueDate: true,
            cost: true,
            currency: true,
            client: { select: { companyName: true } },
          },
        })
      : Promise.resolve([]),
    canViewFinance
      ? prisma.invoice.findMany({
          orderBy: { createdAt: "desc" },
          take: 5,
          select: {
            id: true,
            invoiceNumber: true,
            title: true,
            currency: true,
            totalAmount: true,
            paidAmount: true,
            dueDate: true,
            status: true,
            client: { select: { name: true, companyName: true } },
          },
        })
      : Promise.resolve([]),
    canViewFinance
      ? prisma.payment.findMany({
          where: { verificationStatus: "PENDING" },
          orderBy: { createdAt: "desc" },
          take: 5,
          select: {
            id: true,
            amount: true,
            currency: true,
            method: true,
            source: true,
            trxId: true,
            paidAt: true,
            proofFileId: true,
            client: { select: { name: true, companyName: true } },
            invoice: { select: { invoiceNumber: true } },
          },
        })
      : Promise.resolve([]),
    prisma.holiday.findMany({
      where: {
        date: { gte: weekStartUtc, lte: sixtyDaysOut },
      },
      orderBy: { date: "asc" },
      select: { id: true, date: true, name: true },
    }),
  ]);

  const holidayGroups = buildHolidayGroups(holidaysRaw);
  const ongoingHoliday =
    holidayGroups.find((g) => todayIso >= g.firstDate && todayIso <= g.lastDate) ?? null;
  const upcomingHoliday =
    holidayGroups.find((g) => g.firstDate > todayIso) ?? null;
  const daysUntilHoliday = upcomingHoliday
    ? diffDaysFromIso(upcomingHoliday.firstDate, todayIso)
    : null;

  const domainRenewals: DashboardRenewalItem[] = upcomingDomains.map((d) => {
    const dueIso = toIsoDateOnly(d.renewalDate);
    return {
      id: d.id,
      name: d.domainName,
      source: "domain",
      category: "domain",
      dueDate: dueIso,
      daysLeft: diffDaysFromIso(dueIso, todayIso),
      clientName: d.client?.companyName ?? null,
      cost: d.price ? Number(d.price) : null,
      currency: d.currency,
    };
  });

  const reminderRenewals: DashboardRenewalItem[] = upcomingReminders.map((r) => {
    const dueIso = toIsoDateOnly(r.dueDate);
    return {
      id: r.id,
      name: r.name,
      source: "reminder",
      category: r.category,
      dueDate: dueIso,
      daysLeft: diffDaysFromIso(dueIso, todayIso),
      clientName: r.client?.companyName ?? null,
      cost: Number(r.cost),
      currency: r.currency,
    };
  });

  const upcomingRenewals = [...domainRenewals, ...reminderRenewals].sort(
    (a, b) => a.daysLeft - b.daysLeft
  );

  const recentInvoices: DashboardInvoiceRow[] = recentInvoicesRaw.map((inv) => ({
    id: inv.id,
    invoiceNumber: inv.invoiceNumber,
    title: inv.title,
    clientName: inv.client.companyName || inv.client.name,
    currency: inv.currency,
    totalAmount: Number(inv.totalAmount),
    paidAmount: Number(inv.paidAmount),
    dueDate: toIsoDateOnly(inv.dueDate),
    status: inv.status,
  }));

  const pendingPayments: DashboardPendingPaymentRow[] = pendingPaymentsRaw.map((pay) => ({
    id: pay.id,
    invoiceNumber: pay.invoice.invoiceNumber,
    clientName: pay.client.companyName || pay.client.name,
    amount: Number(pay.amount),
    currency: pay.currency,
    method: pay.method,
    source: pay.source,
    trxId: pay.trxId,
    paidAt: pay.paidAt.toISOString(),
    proofFileId: pay.proofFileId,
  }));

  const employees: DashboardEmployeeItem[] = employeesRaw.map((e) => ({
    id: e.id,
    userId: e.userId,
    fullName: e.fullName,
    designation: e.designation,
    department: e.department,
    officeStart: e.officeStart,
  }));

  const currentEmployee = employees.find((e) => e.userId === ctx.userId) ?? null;

  const weekAttendance: DashboardAttendanceRow[] = weekAttendanceRaw.map((a) => ({
    id: a.id,
    employeeId: a.employeeId,
    date: toIsoDateOnly(a.date),
    clockIn: a.clockIn ? a.clockIn.toISOString() : null,
    clockOut: a.clockOut ? a.clockOut.toISOString() : null,
  }));

  const yearLeaves: DashboardLeaveRow[] = yearLeavesRaw.map((l) => ({
    id: l.id,
    employeeId: l.employeeId,
    fromDate: toIsoDateOnly(l.fromDate),
    toDate: toIsoDateOnly(l.toDate),
    isHalfDay: l.isHalfDay,
  }));

  const holidays: DashboardHolidayRow[] = holidaysRaw.map((h) => ({
    id: h.id,
    date: toIsoDateOnly(h.date),
    name: h.name,
  }));

  const userName = userRecord?.name || userRecord?.email || "User";
  const myActiveProjectsCount = activeProjectsList.filter((p) => {
    if (isSuperAdmin) return true;
    const members = Array.isArray(p.teamMembers)
      ? p.teamMembers.filter((m): m is string => typeof m === "string")
      : [];
    return (
      members.includes(userName) ||
      (currentEmployee ? members.includes(currentEmployee.id) || members.includes(currentEmployee.fullName) : false)
    );
  }).length;

  const myTasksDueTodayCount = myTasksRaw.filter(
    (tk) => tk.dueDate && toIsoDateOnly(tk.dueDate) === todayIso
  ).length;

  const totalOpenAmount = Number(openInvoicesAgg._sum.totalAmount ?? 0);
  const totalOpenPaid = Number(openInvoicesAgg._sum.paidAmount ?? 0);
  const openInvoicesOutstandingBdt = Math.max(0, totalOpenAmount - totalOpenPaid);
  const criticalRenewalsCount = upcomingRenewals.filter((r) => r.daysLeft <= 15).length;

  const dailyInspiration = getDailyInspiration();

  return (
    <DashboardView
      userName={userName}
      todayIso={todayIso}
      weekStartIso={weekStartIso}
      officeStart={workspaceSetting?.officeStart || "11:00"}
      weekendDay={workspaceSetting?.weekendDay ?? 5}
      isSuperAdmin={isSuperAdmin}
      canViewLeads={canViewLeads}
      canViewFinance={canViewFinance}
      canViewClients={canViewClients}
      canViewServices={canViewServices}
      canViewLicenses={canViewLicenses}
      canViewRenewals={canViewRenewals}
      revenueBDT={Number(paidInvoicesBdt._sum.paidAmount ?? 0)}
      revenueUSD={Number(paidInvoicesUsd._sum.paidAmount ?? 0)}
      metrics={{
        activeClients,
        activeServices,
        activeLicenses,
        alertLicenses,
        openInvoicesCount: openInvoicesAgg._count._all,
        overdueInvoicesCount,
        openInvoicesOutstandingBdt,
        pendingPaymentsCount: pendingPaymentsAgg._count._all,
        pendingPaymentsAmountBdt: Number(pendingPaymentsAgg._sum.amount ?? 0),
        activeProjects: myActiveProjectsCount,
        myPendingTasksCount: myTasksRaw.length,
        myTasksDueTodayCount,
        upcomingRenewalsCount: upcomingRenewals.length,
        criticalRenewalsCount,
      }}
      employees={employees}
      currentEmployeeId={currentEmployee?.id ?? null}
      weekAttendance={weekAttendance}
      yearLeaves={yearLeaves}
      holidays={holidays}
      recentInvoices={recentInvoices}
      pendingPayments={pendingPayments}
      upcomingRenewals={upcomingRenewals}
      ongoingHoliday={ongoingHoliday}
      upcomingHoliday={upcomingHoliday}
      daysUntilHoliday={daysUntilHoliday}
      dailyInspiration={dailyInspiration}
    />
  );
}
