import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import {
  diffCalendarDays,
  formatDateOnlyIso,
  getDhakaTodayIso,
  parseIsoDateOnly,
  serializeDecimal,
  timingSafeStringEqual,
  toMoney,
} from "@/lib/billing/helpers";
import {
  createInvoiceFromInstallment,
  createInvoiceFromService,
} from "@/lib/billing/invoice-engine";
import { evaluateServiceLicenseState } from "@/lib/billing/license-engine";
import { sendBillingNotification } from "@/lib/notifications/dispatcher";

const LICENSE_SYNC_CONCURRENCY = 5;

function verifyCronBearer(req: NextRequest): { ok: true } | { ok: false; status: 401 | 503; error: string } {
  const cronSecret = process.env.CRON_SECRET?.trim();
  if (!cronSecret) {
    return { ok: false, status: 503, error: "CRON_SECRET is not configured on the server" };
  }

  const authHeader = req.headers.get("authorization");
  if (!authHeader || !authHeader.toLowerCase().startsWith("bearer ")) {
    return { ok: false, status: 401, error: "Missing Authorization Bearer token" };
  }

  const provided = authHeader.slice(7).trim();
  if (!timingSafeStringEqual(provided, cronSecret)) {
    return { ok: false, status: 401, error: "Invalid cron secret" };
  }

  return { ok: true };
}

export async function POST(req: NextRequest) {
  const startedAt = Date.now();
  const auth = verifyCronBearer(req);
  if (!auth.ok) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  const todayIso = getDhakaTodayIso();
  const todayDate = parseIsoDateOnly(todayIso);

  const summary = {
    ok: true,
    runDate: todayIso,
    autoInvoicing: {
      recurringChecked: 0,
      recurringCreated: 0,
      recurringSkippedIdempotent: 0,
      installmentsChecked: 0,
      installmentsCreated: 0,
      installmentsSkippedIdempotent: 0,
      errors: [] as string[],
    },
    overdueAndLicenses: {
      invoicesMarkedOverdue: 0,
      instancesEvaluated: 0,
      statusTransitions: 0,
      suspendedCount: 0,
      errors: [] as string[],
    },
    reminders: {
      invoicesEvaluated: 0,
      sent: 0,
      skipped: 0,
      failed: 0,
    },
  };

  try {
    // =========================================================================
    // JOB 1: Idempotent Auto-Invoice Generation (Recurring + DATE Installments)
    // =========================================================================
    const [activeRecurringServices, pendingDateInstallments] = await Promise.all([
      prisma.clientService.findMany({
        where: {
          status: "ACTIVE",
          billingType: "RECURRING",
          nextBillingDate: { not: null },
        },
        select: {
          id: true,
          nextBillingDate: true,
          autoInvoiceDaysBefore: true,
        },
      }),
      prisma.projectInstallment.findMany({
        where: {
          status: "PENDING",
          triggerType: "DATE",
          dueDate: { not: null },
          service: { status: "ACTIVE" },
        },
        select: {
          id: true,
          dueDate: true,
          service: { select: { autoInvoiceDaysBefore: true } },
        },
      }),
    ]);

    const dueServices = activeRecurringServices.filter((svc) => {
      if (!svc.nextBillingDate) return false;
      return diffCalendarDays(svc.nextBillingDate, todayDate) <= svc.autoInvoiceDaysBefore;
    });
    summary.autoInvoicing.recurringChecked = dueServices.length;

    for (const svc of dueServices) {
      try {
        const res = await createInvoiceFromService(svc.id, svc.nextBillingDate!, null);
        if (res.created) {
          summary.autoInvoicing.recurringCreated += 1;
        } else {
          summary.autoInvoicing.recurringSkippedIdempotent += 1;
        }
      } catch (err: unknown) {
        const msg = err instanceof Error ? err.message : "Unknown error";
        summary.autoInvoicing.errors.push(`service:${svc.id}: ${msg}`);
      }
    }

    const dueInstallments = pendingDateInstallments.filter((inst) => {
      if (!inst.dueDate) return false;
      return diffCalendarDays(inst.dueDate, todayDate) <= inst.service.autoInvoiceDaysBefore;
    });
    summary.autoInvoicing.installmentsChecked = dueInstallments.length;

    for (const inst of dueInstallments) {
      try {
        const res = await createInvoiceFromInstallment(inst.id, null);
        if (res.created) {
          summary.autoInvoicing.installmentsCreated += 1;
        } else {
          summary.autoInvoicing.installmentsSkippedIdempotent += 1;
        }
      } catch (err: unknown) {
        const msg = err instanceof Error ? err.message : "Unknown error";
        summary.autoInvoicing.errors.push(`installment:${inst.id}: ${msg}`);
      }
    }

    // =========================================================================
    // JOB 2: Mark Overdue Invoices & Sync All SoftwareInstance Kill-Switch States
    // =========================================================================
    const [overdueUpdate, instances] = await Promise.all([
      prisma.invoice.updateMany({
        where: {
          status: { in: ["SENT", "PARTIAL"] },
          dueDate: { lt: todayDate },
        },
        data: { status: "OVERDUE" },
      }),
      prisma.softwareInstance.findMany({
        select: { id: true, serviceId: true },
      }),
    ]);

    summary.overdueAndLicenses.invoicesMarkedOverdue = overdueUpdate.count;
    summary.overdueAndLicenses.instancesEvaluated = instances.length;

    // Bounded concurrency batch evaluation
    for (let i = 0; i < instances.length; i += LICENSE_SYNC_CONCURRENCY) {
      const batch = instances.slice(i, i + LICENSE_SYNC_CONCURRENCY);
      const batchResults = await Promise.all(
        batch.map(async (inst) => {
          try {
            const evalRes = await evaluateServiceLicenseState(inst.serviceId);
            return { ok: true as const, evalRes };
          } catch (err: unknown) {
            return {
              ok: false as const,
              error: `instance:${inst.id}: ${err instanceof Error ? err.message : "Unknown error"}`,
            };
          }
        })
      );

      for (const item of batchResults) {
        if (!item.ok) {
          summary.overdueAndLicenses.errors.push(item.error);
          continue;
        }
        if (item.evalRes) {
          if (item.evalRes.previousStatus !== item.evalRes.status) {
            summary.overdueAndLicenses.statusTransitions += 1;
          }
          if (item.evalRes.status === "SUSPENDED") {
            summary.overdueAndLicenses.suspendedCount += 1;
          }
        }
      }
    }

    // =========================================================================
    // JOB 3: Idempotent Billing & Suspension Reminder Dispatch
    // =========================================================================
    const unpaidInvoices = await prisma.invoice.findMany({
      where: {
        status: { in: ["SENT", "PARTIAL", "OVERDUE"] },
      },
      select: {
        id: true,
        invoiceNumber: true,
        title: true,
        currency: true,
        totalAmount: true,
        paidAmount: true,
        dueDate: true,
        status: true,
        client: {
          select: {
            name: true,
            companyName: true,
            email: true,
            phone: true,
          },
        },
        service: {
          select: {
            name: true,
            graceDays: true,
            autoSuspendEnabled: true,
            softwareInstance: {
              select: {
                id: true,
                appName: true,
                status: true,
                manualOverrideUntil: true,
              },
            },
          },
        },
      },
    });

    summary.reminders.invoicesEvaluated = unpaidInvoices.length;

    const recordDispatch = (status: "SENT" | "FAILED" | "SKIPPED", alreadySent: boolean) => {
      if (alreadySent || status === "SKIPPED") {
        summary.reminders.skipped += 1;
      } else if (status === "SENT") {
        summary.reminders.sent += 1;
      } else {
        summary.reminders.failed += 1;
      }
    };

    for (const inv of unpaidInvoices) {
      const dueAmount = toMoney(
        Math.max(0, serializeDecimal(inv.totalAmount) - serializeDecimal(inv.paidAmount))
      );
      if (dueAmount <= 0) continue;

      const daysUntilDue = diffCalendarDays(inv.dueDate, todayDate);
      const daysOverdue = daysUntilDue < 0 ? Math.abs(daysUntilDue) : 0;
      const clientName = inv.client.companyName || inv.client.name;
      const dueDateStr = formatDateOnlyIso(inv.dueDate);
      const amountText = `${inv.currency} ${dueAmount.toFixed(2)}`;

      let stage: "due_soon" | "overdue_day1" | "final_warning" | "suspended" | null = null;
      let subject = "";
      let message = "";

      const instance = inv.service?.softwareInstance ?? null;
      const graceDays = inv.service?.graceDays ?? 5;
      const autoSuspend = inv.service?.autoSuspendEnabled ?? false;

      if (instance && instance.status === "SUSPENDED") {
        stage = "suspended";
        subject = `Service Suspended: ${instance.appName} (${inv.invoiceNumber})`;
        message = `Dear ${clientName}, ${instance.appName} has been temporarily suspended due to overdue invoice ${inv.invoiceNumber} (${amountText}, due ${dueDateStr}). Submit payment via your portal to restore access immediately.`;
      } else if (autoSuspend && daysOverdue > 0 && daysOverdue === graceDays) {
        stage = "final_warning";
        subject = `Final Notice (24h before suspension): ${inv.invoiceNumber}`;
        message = `Dear ${clientName}, invoice ${inv.invoiceNumber} (${amountText}) is ${daysOverdue} day(s) overdue. Please settle within 24 hours to avoid automatic service suspension.`;
      } else if (daysOverdue === 1) {
        stage = "overdue_day1";
        subject = `Invoice Overdue: ${inv.invoiceNumber}`;
        message = `Dear ${clientName}, invoice ${inv.invoiceNumber} (${amountText}) was due on ${dueDateStr}. Please complete payment at your earliest convenience.`;
      } else if (daysUntilDue >= 1 && daysUntilDue <= 3) {
        stage = "due_soon";
        subject = `Upcoming Invoice Due in ${daysUntilDue} day(s): ${inv.invoiceNumber}`;
        message = `Dear ${clientName}, friendly reminder that invoice ${inv.invoiceNumber} (${amountText}) is due on ${dueDateStr}.`;
      }

      if (!stage) continue;

      const dispatches = [];
      if (inv.client.phone) {
        dispatches.push(
          sendBillingNotification({
            idempotencyKey: `inv_${inv.id}_${stage}_sms`,
            channel: "SMS",
            recipient: inv.client.phone,
            subject,
            message,
            entityType: "INVOICE",
            entityId: inv.id,
          })
        );
      }
      if (inv.client.email) {
        dispatches.push(
          sendBillingNotification({
            idempotencyKey: `inv_${inv.id}_${stage}_email`,
            channel: "EMAIL",
            recipient: inv.client.email,
            subject,
            message,
            entityType: "INVOICE",
            entityId: inv.id,
          })
        );
      }
      if (stage === "final_warning" || stage === "suspended") {
        dispatches.push(
          sendBillingNotification({
            idempotencyKey: `inv_${inv.id}_${stage}_in_app_admins`,
            channel: "IN_APP",
            recipient: "ADMINS",
            subject,
            message: `${clientName}: ${inv.invoiceNumber} (${amountText}) — ${stage === "suspended" ? "License SUSPENDED" : "24h final warning before suspension"}.`,
            entityType: stage === "suspended" && instance ? "LICENSE" : "INVOICE",
            entityId: stage === "suspended" && instance ? instance.id : inv.id,
            link: stage === "suspended" ? "/billing/licenses" : "/finance/invoices",
            inAppType: stage === "suspended" ? "error" : "warning",
          })
        );
      }

      const results = await Promise.all(dispatches);
      for (const r of results) {
        recordDispatch(r.status, r.alreadySent);
      }
    }

    return NextResponse.json(
      {
        ...summary,
        durationMs: Date.now() - startedAt,
      },
      { status: 200 }
    );
  } catch (err: unknown) {
    console.error("POST /api/cron/daily-billing error:", err);
    return NextResponse.json(
      {
        ok: false,
        error: "Daily billing cron execution failed",
        durationMs: Date.now() - startedAt,
      },
      { status: 500 }
    );
  }
}
