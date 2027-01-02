import { NextRequest, NextResponse } from "next/server";
import type { BillingCycle, LicenseStatus } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import {
  addDaysToDateOnly,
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
import {
  evaluateServiceLicenseState,
  maybeTriggerStatusSyncWebhookForEval,
} from "@/lib/billing/license-engine";
import { sendBillingNotification } from "@/lib/notifications/dispatcher";

const LICENSE_SYNC_CONCURRENCY = 5;

/**
 * Computes the exact calendar date on which a recurring service invoice should be auto-generated.
 * For MONTHLY services due on the 10th with `autoInvoiceDaysBefore >= 13`, locks the trigger date
 * to the exact 25th of the previous month (28/29/30/31-day safe, never firing early on Feb 22).
 */
function resolveServiceTriggerDate(
  nextBillingDate: Date,
  billingCycle: BillingCycle | null,
  autoInvoiceDaysBefore: number
): Date {
  const normalized = parseIsoDateOnly(nextBillingDate);
  if (
    billingCycle === "MONTHLY" &&
    normalized.getUTCDate() === 10 &&
    autoInvoiceDaysBefore >= 13
  ) {
    const year = normalized.getUTCFullYear();
    const month = normalized.getUTCMonth();
    const prevYear = month === 0 ? year - 1 : year;
    const prevMonth = month === 0 ? 11 : month - 1;
    return new Date(Date.UTC(prevYear, prevMonth, 25));
  }
  return addDaysToDateOnly(normalized, -autoInvoiceDaysBefore);
}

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

  const dryRunParam = req.nextUrl.searchParams.get("dryRun")?.trim().toLowerCase();
  const dryRun = dryRunParam === "1" || dryRunParam === "true";

  const todayIso = getDhakaTodayIso();
  const todayDate = parseIsoDateOnly(todayIso);

  const planned = {
    recurringInvoices: [] as Array<{
      serviceId: string;
      name: string;
      billingDate: string;
      triggerDate: string;
      idempotencyKey: string;
      alreadyExists: boolean;
    }>,
    installmentInvoices: [] as Array<{
      installmentId: string;
      dueDate: string;
      idempotencyKey: string;
      alreadyExists: boolean;
    }>,
    licenseTransitions: [] as Array<{
      instanceId: string;
      serviceId: string;
      from: LicenseStatus | null;
      to: LicenseStatus;
      reminderMode: string;
    }>,
    reminders: [] as Array<{
      invoiceId: string;
      invoiceNumber: string;
      stage: "due_soon" | "overdue_day1" | "final_warning" | "suspended";
      daysUntilDue: number;
      daysOverdue: number;
    }>,
  };

  const summary = {
    ok: true,
    dryRun,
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
      unlockWebhooksTriggered: 0,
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
          name: true,
          billingCycle: true,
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

    const dueServices = activeRecurringServices
      .map((svc) => {
        if (!svc.nextBillingDate) return null;
        const triggerDate = resolveServiceTriggerDate(
          svc.nextBillingDate,
          svc.billingCycle,
          svc.autoInvoiceDaysBefore
        );
        return diffCalendarDays(triggerDate, todayDate) <= 0 ? { svc, triggerDate } : null;
      })
      .filter((entry): entry is NonNullable<typeof entry> => entry !== null);
    summary.autoInvoicing.recurringChecked = dueServices.length;

    for (const { svc, triggerDate } of dueServices) {
      if (dryRun) {
        const billingDateIso = formatDateOnlyIso(svc.nextBillingDate!);
        const idempotencyKey = `sub_${svc.id}_${billingDateIso.replace(/-/g, "_")}`;
        const existing = await prisma.invoice.findUnique({
          where: { idempotencyKey },
          select: { id: true },
        });
        if (existing) {
          summary.autoInvoicing.recurringSkippedIdempotent += 1;
        } else {
          summary.autoInvoicing.recurringCreated += 1;
        }
        planned.recurringInvoices.push({
          serviceId: svc.id,
          name: svc.name,
          billingDate: billingDateIso,
          triggerDate: formatDateOnlyIso(triggerDate),
          idempotencyKey,
          alreadyExists: Boolean(existing),
        });
        continue;
      }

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
      if (dryRun) {
        const idempotencyKey = `inst_${inst.id}`;
        const existing = await prisma.invoice.findUnique({
          where: { idempotencyKey },
          select: { id: true },
        });
        if (existing) {
          summary.autoInvoicing.installmentsSkippedIdempotent += 1;
        } else {
          summary.autoInvoicing.installmentsCreated += 1;
        }
        planned.installmentInvoices.push({
          installmentId: inst.id,
          dueDate: formatDateOnlyIso(inst.dueDate!),
          idempotencyKey,
          alreadyExists: Boolean(existing),
        });
        continue;
      }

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
    const [overdueResult, instances] = await Promise.all([
      dryRun
        ? prisma.invoice
            .count({
              where: {
                status: { in: ["SENT", "PARTIAL"] },
                dueDate: { lt: todayDate },
              },
            })
            .then((count) => ({ count }))
        : prisma.invoice.updateMany({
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

    summary.overdueAndLicenses.invoicesMarkedOverdue = overdueResult.count;
    summary.overdueAndLicenses.instancesEvaluated = instances.length;

    const plannedStatusByService = new Map<string, LicenseStatus>();

    // Bounded concurrency batch evaluation
    for (let i = 0; i < instances.length; i += LICENSE_SYNC_CONCURRENCY) {
      const batch = instances.slice(i, i + LICENSE_SYNC_CONCURRENCY);
      const batchResults = await Promise.all(
        batch.map(async (inst) => {
          try {
            const evalRes = await evaluateServiceLicenseState(inst.serviceId, prisma, {
              persist: !dryRun,
            });
            const webhookRes =
              !dryRun && evalRes ? await maybeTriggerStatusSyncWebhookForEval(evalRes) : null;
            return { ok: true as const, evalRes, webhookRes };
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
          plannedStatusByService.set(item.evalRes.serviceId, item.evalRes.status);
          if (item.evalRes.previousStatus !== item.evalRes.status) {
            summary.overdueAndLicenses.statusTransitions += 1;
            if (dryRun && item.evalRes.instanceId) {
              planned.licenseTransitions.push({
                instanceId: item.evalRes.instanceId,
                serviceId: item.evalRes.serviceId,
                from: item.evalRes.previousStatus,
                to: item.evalRes.status,
                reminderMode: item.evalRes.reminderMode,
              });
            }
          }
          if (item.evalRes.status === "SUSPENDED") {
            summary.overdueAndLicenses.suspendedCount += 1;
          }
          if (item.webhookRes?.triggered) {
            summary.overdueAndLicenses.unlockWebhooksTriggered += 1;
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
        serviceId: true,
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
      const effectiveInstanceStatus =
        (inv.serviceId ? plannedStatusByService.get(inv.serviceId) : undefined) ??
        instance?.status ??
        null;
      const graceDays = inv.service?.graceDays ?? 5;
      const autoSuspend = inv.service?.autoSuspendEnabled ?? false;
      const overrideActive = Boolean(
        instance?.manualOverrideUntil &&
          diffCalendarDays(instance.manualOverrideUntil, todayDate) >= 0
      );

      if (instance && effectiveInstanceStatus === "SUSPENDED") {
        stage = "suspended";
        subject = `Service Suspended: ${instance.appName} (${inv.invoiceNumber})`;
        message = `Dear ${clientName}, ${instance.appName} has been temporarily suspended due to overdue invoice ${inv.invoiceNumber} (${amountText}, due ${dueDateStr}). Submit payment via your portal to restore access immediately.`;
      } else if (
        autoSuspend &&
        !overrideActive &&
        ((graceDays === 0 && daysUntilDue === 0) ||
          (graceDays > 0 && daysOverdue >= graceDays))
      ) {
        stage = "final_warning";
        subject = `Final Notice (24h before suspension): ${inv.invoiceNumber}`;
        message =
          daysUntilDue === 0
            ? `Dear ${clientName}, invoice ${inv.invoiceNumber} (${amountText}) is due today (${dueDateStr}). Please settle before the end of the day to avoid automatic service suspension.`
            : `Dear ${clientName}, invoice ${inv.invoiceNumber} (${amountText}) is ${daysOverdue} day(s) overdue. Please settle within 24 hours to avoid automatic service suspension.`;
      } else if (daysOverdue >= 1 && (graceDays === 0 || daysOverdue < graceDays)) {
        stage = "overdue_day1";
        subject = `Invoice Overdue: ${inv.invoiceNumber}`;
        message = `Dear ${clientName}, invoice ${inv.invoiceNumber} (${amountText}) was due on ${dueDateStr}. Please complete payment at your earliest convenience.`;
      } else if (daysUntilDue >= 0 && daysUntilDue <= 3) {
        stage = "due_soon";
        subject =
          daysUntilDue === 0
            ? `Invoice Due Today: ${inv.invoiceNumber}`
            : `Upcoming Invoice Due in ${daysUntilDue} day(s): ${inv.invoiceNumber}`;
        message =
          daysUntilDue === 0
            ? `Dear ${clientName}, friendly reminder that invoice ${inv.invoiceNumber} (${amountText}) is due today (${dueDateStr}).`
            : `Dear ${clientName}, friendly reminder that invoice ${inv.invoiceNumber} (${amountText}) is due on ${dueDateStr}.`;
      }

      if (!stage) continue;

      if (dryRun) {
        planned.reminders.push({
          invoiceId: inv.id,
          invoiceNumber: inv.invoiceNumber,
          stage,
          daysUntilDue,
          daysOverdue,
        });
        summary.reminders.skipped += 1;
        continue;
      }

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
            message: `${clientName}: ${inv.invoiceNumber} (${amountText}) — ${stage === "suspended" ? "License SUSPENDED" : "Final warning before suspension"}.`,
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
        ...(dryRun ? { planned } : {}),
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
