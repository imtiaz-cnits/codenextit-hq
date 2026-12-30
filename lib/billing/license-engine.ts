import type { LicenseStatus } from "@prisma/client";
import { prisma } from "../prisma";
import {
  diffCalendarDays,
  formatDateOnlyIso,
  getDhakaTodayIso,
  hmacSha256Hex,
  parseIsoDateOnly,
  toMoney,
  validateWebhookUrl,
  type DbClient,
} from "./helpers";

export interface LicenseEvaluationResult {
  instanceId: string | null;
  serviceId: string;
  serviceName: string;
  appName: string | null;
  status: LicenseStatus;
  previousStatus: LicenseStatus | null;
  locked: boolean;
  dueAmount: number;
  currency: string;
  overdueCount: number;
  earliestDueDate: string | null;
  overrideUntil: string | null;
  customLockMessage: string | null;
  webhookUnlockUrl: string | null;
  webhookSecretHash: string | null;
}

export interface UnlockWebhookInstance {
  id: string;
  serviceId: string;
  appName: string;
  status: LicenseStatus;
  webhookUnlockUrl: string | null;
  webhookSecretHash: string | null;
}

export interface UnlockWebhookResult {
  triggered: boolean;
  ok: boolean;
  statusCode?: number;
  reason?: string;
}

/**
 * Strictly service-level license state evaluator.
 * Only invoices attached to the specific `serviceId` influence that service's
 * SoftwareInstance lock state (`ACTIVE | WARNING | GRACE | SUSPENDED`).
 */
export async function evaluateServiceLicenseState(
  serviceId: string,
  db: DbClient = prisma
): Promise<LicenseEvaluationResult | null> {
  const [service, unpaidInvoices] = await Promise.all([
    db.clientService.findUnique({
      where: { id: serviceId },
      select: {
        id: true,
        name: true,
        currency: true,
        graceDays: true,
        autoSuspendEnabled: true,
        softwareInstance: {
          select: {
            id: true,
            appName: true,
            status: true,
            manualOverrideUntil: true,
            customLockMessage: true,
            webhookUnlockUrl: true,
            webhookSecretHash: true,
          },
        },
      },
    }),
    db.invoice.findMany({
      where: {
        serviceId,
        status: { in: ["SENT", "PARTIAL", "OVERDUE"] },
      },
      orderBy: { dueDate: "asc" },
      select: {
        id: true,
        totalAmount: true,
        paidAmount: true,
        dueDate: true,
      },
    }),
  ]);

  if (!service) return null;

  const instance = service.softwareInstance;
  const today = parseIsoDateOnly(getDhakaTodayIso());

  let dueAmount = 0;
  let overdueCount = 0;
  let maxDaysOverdue = 0;
  let hasDueWithin3Days = false;
  let earliestDueDate: Date | null = null;

  for (const inv of unpaidInvoices) {
    const remaining = toMoney(toMoney(inv.totalAmount) - toMoney(inv.paidAmount));
    if (remaining <= 0) continue;

    dueAmount = toMoney(dueAmount + remaining);
    if (!earliestDueDate || inv.dueDate < earliestDueDate) {
      earliestDueDate = inv.dueDate;
    }

    const daysUntilDue = diffCalendarDays(inv.dueDate, today);
    if (daysUntilDue < 0) {
      overdueCount += 1;
      const daysOverdue = Math.abs(daysUntilDue);
      if (daysOverdue > maxDaysOverdue) {
        maxDaysOverdue = daysOverdue;
      }
    } else if (daysUntilDue <= 3) {
      hasDueWithin3Days = true;
    }
  }

  const overrideActive = Boolean(
    instance?.manualOverrideUntil &&
      diffCalendarDays(instance.manualOverrideUntil, today) >= 0
  );

  let computedStatus: LicenseStatus = "ACTIVE";
  if (dueAmount > 0) {
    if (maxDaysOverdue > service.graceDays) {
      computedStatus = "SUSPENDED";
    } else if (maxDaysOverdue > 0) {
      computedStatus = "GRACE";
    } else if (hasDueWithin3Days) {
      computedStatus = "WARNING";
    }
  }

  // Respect service auto-suspend flag: keep ACTIVE or WARNING (never SUSPENDED)
  if (!service.autoSuspendEnabled) {
    if (computedStatus === "SUSPENDED" || computedStatus === "GRACE") {
      computedStatus = hasDueWithin3Days || overdueCount > 0 ? "WARNING" : "ACTIVE";
    }
  }

  // Respect active manual grace override: cap at WARNING (never SUSPENDED)
  if (overrideActive && (computedStatus === "SUSPENDED" || computedStatus === "GRACE")) {
    computedStatus = "WARNING";
  }

  const previousStatus = instance?.status ?? null;
  if (instance && instance.status !== computedStatus) {
    await db.softwareInstance.update({
      where: { id: instance.id },
      data: { status: computedStatus },
    });
  }

  return {
    instanceId: instance?.id ?? null,
    serviceId: service.id,
    serviceName: service.name,
    appName: instance?.appName ?? null,
    status: computedStatus,
    previousStatus,
    locked: computedStatus === "SUSPENDED",
    dueAmount,
    currency: service.currency,
    overdueCount,
    earliestDueDate: earliestDueDate ? formatDateOnlyIso(earliestDueDate) : null,
    overrideUntil: instance?.manualOverrideUntil
      ? formatDateOnlyIso(instance.manualOverrideUntil)
      : null,
    customLockMessage: instance?.customLockMessage ?? null,
    webhookUnlockUrl: instance?.webhookUnlockUrl ?? null,
    webhookSecretHash: instance?.webhookSecretHash ?? null,
  };
}

/**
 * Non-blocking signed POST to the client application's unlock webhook
 * so it flushes cached lock state immediately upon payment settlement.
 * Never throws if the remote endpoint times out or fails.
 */
export async function triggerLicenseUnlockWebhook(
  instance: UnlockWebhookInstance
): Promise<UnlockWebhookResult> {
  if (!instance.webhookUnlockUrl) {
    return { triggered: false, ok: false, reason: "no_webhook_url" };
  }

  let safeUrl: string;
  try {
    safeUrl = validateWebhookUrl(instance.webhookUnlockUrl);
  } catch (err: unknown) {
    return {
      triggered: false,
      ok: false,
      reason: err instanceof Error ? err.message : "invalid_webhook_url",
    };
  }

  const payload = JSON.stringify({
    event: "license.unlocked",
    instanceId: instance.id,
    serviceId: instance.serviceId,
    appName: instance.appName,
    status: instance.status,
    locked: instance.status === "SUSPENDED",
    timestamp: new Date().toISOString(),
  });

  const signingSecret = process.env.LICENSE_WEBHOOK_SECRET?.trim();
  if (!signingSecret) {
    console.warn(
      `[license-unlock-webhook] LICENSE_WEBHOOK_SECRET is not configured — skipping unlock webhook for instance ${instance.id}`
    );
    return {
      triggered: false,
      ok: false,
      reason: "no_license_webhook_secret",
    };
  }
  const signature = `sha256=${hmacSha256Hex(signingSecret, payload)}`;

  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), 5000);

  try {
    const res = await fetch(safeUrl, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-CNIT-Signature": signature,
        "X-CNIT-Event": "license.unlocked",
      },
      body: payload,
      signal: controller.signal,
    });

    if (!res.ok) {
      console.warn(
        `[license-unlock-webhook] Non-OK response (${res.status}) from ${safeUrl} for instance ${instance.id}`
      );
    }

    return {
      triggered: true,
      ok: res.ok,
      statusCode: res.status,
    };
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "webhook_request_failed";
    console.warn(
      `[license-unlock-webhook] Failed calling ${safeUrl} for instance ${instance.id}: ${message}`
    );
    return {
      triggered: true,
      ok: false,
      reason: message,
    };
  } finally {
    clearTimeout(timeoutId);
  }
}
