import crypto from "crypto";
import type { LicenseStatus } from "@prisma/client";
import { prisma } from "../prisma";
import {
  addDaysToDateOnly,
  diffCalendarDays,
  formatDateOnlyIso,
  getDhakaTodayIso,
  hmacSha256Hex,
  parseIsoDateOnly,
  toMoney,
  validateWebhookUrl,
  type DbClient,
} from "./helpers";

export type ReminderMode = "NONE" | "NAVBAR" | "MODAL" | "LOCKED";

export interface LicenseEvaluationResult {
  instanceId: string | null;
  serviceId: string;
  serviceName: string;
  appName: string | null;
  status: LicenseStatus;
  previousStatus: LicenseStatus | null;
  reminderMode: ReminderMode;
  locked: boolean;
  dueAmount: number;
  currency: string;
  overdueCount: number;
  earliestInvoiceId: string | null;
  earliestInvoiceNumber: string | null;
  earliestDueDate: string | null;
  lockDate: string | null;
  daysOverdue: number;
  daysUntilDue: number | null;
  graceDays: number;
  overrideUntil: string | null;
  customLockMessage: string | null;
  webhookUnlockUrl: string | null;
}

export type LicenseWebhookEvent = "license.unlocked" | "license.status_changed";

export interface UnlockWebhookInstance {
  id: string;
  serviceId: string;
  appName: string;
  status: LicenseStatus;
  reminderMode?: ReminderMode;
  webhookUnlockUrl: string | null;
  event?: LicenseWebhookEvent;
}

export interface UnlockWebhookResult {
  triggered: boolean;
  ok: boolean;
  statusCode?: number;
  reason?: string;
}

export interface EvaluateLicenseOptions {
  /** When false (e.g. cron ?dryRun=1), computes state transitions without writing to DB. */
  persist?: boolean;
}

/**
 * Strictly service-level license state evaluator operating in Asia/Dhaka calendar dates.
 * Only unpaid SENT | PARTIAL | OVERDUE invoices attached to `serviceId` affect lock state.
 *
 * Universal relative windows (works for ANY custom monthly due day 1–31 + `graceDays`):
 * - Unpaid invoice with `daysUntilDue >= 9`: WARNING / NAVBAR / locked=false
 * - `0 <= daysUntilDue <= 8` or `1 <= maxDaysOverdue <= graceDays`: GRACE / MODAL / locked=false
 * - `maxDaysOverdue > graceDays` (i.e. on/after `lockDate = dueDate + graceDays + 1`): SUSPENDED / LOCKED / locked=true
 */
export async function evaluateServiceLicenseState(
  serviceId: string,
  db: DbClient = prisma,
  options?: EvaluateLicenseOptions
): Promise<LicenseEvaluationResult | null> {
  const persist = options?.persist ?? true;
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
          },
        },
      },
    }),
    db.invoice.findMany({
      where: {
        serviceId,
        status: { in: ["SENT", "PARTIAL", "OVERDUE"] },
      },
      orderBy: [{ dueDate: "asc" }, { createdAt: "asc" }],
      select: {
        id: true,
        invoiceNumber: true,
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
  let earliestDueDate: Date | null = null;
  let earliestInvoiceId: string | null = null;
  let earliestInvoiceNumber: string | null = null;
  let earliestDaysUntilDue: number | null = null;

  for (const inv of unpaidInvoices) {
    const remaining = toMoney(toMoney(inv.totalAmount) - toMoney(inv.paidAmount));
    if (remaining <= 0) continue;

    dueAmount = toMoney(dueAmount + remaining);
    const daysUntilDue = diffCalendarDays(inv.dueDate, today);

    if (!earliestDueDate || inv.dueDate < earliestDueDate) {
      earliestDueDate = inv.dueDate;
      earliestInvoiceId = inv.id;
      earliestInvoiceNumber = inv.invoiceNumber;
      earliestDaysUntilDue = daysUntilDue;
    }

    if (daysUntilDue < 0) {
      overdueCount += 1;
      const daysOverdue = Math.abs(daysUntilDue);
      if (daysOverdue > maxDaysOverdue) {
        maxDaysOverdue = daysOverdue;
      }
    }
  }

  const overrideActive = Boolean(
    instance?.manualOverrideUntil &&
      diffCalendarDays(instance.manualOverrideUntil, today) >= 0
  );

  let computedStatus: LicenseStatus = "ACTIVE";
  let reminderMode: ReminderMode = "NONE";

  if (dueAmount > 0) {
    if (maxDaysOverdue > service.graceDays) {
      computedStatus = "SUSPENDED";
      reminderMode = "LOCKED";
    } else if (
      maxDaysOverdue >= 1 ||
      (earliestDaysUntilDue !== null &&
        earliestDaysUntilDue >= 0 &&
        earliestDaysUntilDue <= 8)
    ) {
      // 9-day modal window ending on dueDate (e.g. 2nd–10th when due is 10th,
      // 12th–20th when due is 20th) plus any positive grace days after dueDate.
      computedStatus = "GRACE";
      reminderMode = "MODAL";
    } else {
      // Unpaid invoice already issued with 9+ days remaining before dueDate
      computedStatus = "WARNING";
      reminderMode = "NAVBAR";
    }
  }

  // Respect service auto-suspend flag or active manual grace override:
  // suppress SUSPENDED lock and downgrade reminderMode to NAVBAR while unpaid balance exists.
  if (dueAmount > 0 && (!service.autoSuspendEnabled || overrideActive)) {
    if (computedStatus === "SUSPENDED" || (overrideActive && computedStatus === "GRACE")) {
      computedStatus = "WARNING";
      reminderMode = "NAVBAR";
    } else if (!service.autoSuspendEnabled && computedStatus === "GRACE") {
      computedStatus = "WARNING";
      reminderMode = "NAVBAR";
    }
  }

  const previousStatus = instance?.status ?? null;
  if (persist && instance && instance.status !== computedStatus) {
    await db.softwareInstance.update({
      where: { id: instance.id },
      data: { status: computedStatus },
    });
  }

  const earliestDueDateIso = earliestDueDate ? formatDateOnlyIso(earliestDueDate) : null;
  const lockDateIso = earliestDueDate
    ? formatDateOnlyIso(addDaysToDateOnly(earliestDueDate, service.graceDays + 1))
    : null;

  return {
    instanceId: instance?.id ?? null,
    serviceId: service.id,
    serviceName: service.name,
    appName: instance?.appName ?? null,
    status: computedStatus,
    previousStatus,
    reminderMode,
    locked: computedStatus === "SUSPENDED",
    dueAmount,
    currency: service.currency,
    overdueCount,
    earliestInvoiceId,
    earliestInvoiceNumber,
    earliestDueDate: earliestDueDateIso,
    lockDate: lockDateIso,
    daysOverdue: maxDaysOverdue,
    daysUntilDue: earliestDaysUntilDue,
    graceDays: service.graceDays,
    overrideUntil: instance?.manualOverrideUntil
      ? formatDateOnlyIso(instance.manualOverrideUntil)
      : null,
    customLockMessage: instance?.customLockMessage ?? null,
    webhookUnlockUrl: instance?.webhookUnlockUrl ?? null,
  };
}

export function didTransitionToUnlocked(
  evaluation: Pick<LicenseEvaluationResult, "instanceId" | "previousStatus" | "status"> | null
): boolean {
  return Boolean(
    evaluation &&
      evaluation.instanceId &&
      (evaluation.previousStatus === "SUSPENDED" || evaluation.previousStatus === "GRACE") &&
      (evaluation.status === "ACTIVE" || evaluation.status === "WARNING")
  );
}

/**
 * Fires the signed cache-refresh webhook only when an instance actually transitioned
 * out of `SUSPENDED` / `GRACE` into `ACTIVE` / `WARNING`.
 */
export async function maybeTriggerUnlockWebhookForEval(
  evaluation: LicenseEvaluationResult | null
): Promise<UnlockWebhookResult | null> {
  if (!evaluation || !didTransitionToUnlocked(evaluation) || !evaluation.instanceId) {
    return null;
  }
  return triggerLicenseUnlockWebhook({
    id: evaluation.instanceId,
    serviceId: evaluation.serviceId,
    appName: evaluation.appName ?? evaluation.serviceName,
    status: evaluation.status,
    reminderMode: evaluation.reminderMode,
    webhookUnlockUrl: evaluation.webhookUnlockUrl,
    event: "license.unlocked",
  });
}

/**
 * Fires the signed zero-trust cache-refresh webhook whenever a SoftwareInstance's
 * status changes in ANY direction (ACTIVE ↔ WARNING ↔ GRACE ↔ SUSPENDED) so
 * connected client apps immediately re-fetch live truth from `/api/v1/license/status`.
 */
export async function maybeTriggerStatusSyncWebhookForEval(
  evaluation: LicenseEvaluationResult | null
): Promise<UnlockWebhookResult | null> {
  if (
    !evaluation ||
    !evaluation.instanceId ||
    evaluation.previousStatus === null ||
    evaluation.previousStatus === evaluation.status ||
    !evaluation.webhookUnlockUrl
  ) {
    return null;
  }
  const event: LicenseWebhookEvent = evaluation.locked
    ? "license.status_changed"
    : evaluation.previousStatus === "SUSPENDED" || evaluation.previousStatus === "GRACE"
      ? "license.unlocked"
      : "license.status_changed";
  return triggerLicenseUnlockWebhook({
    id: evaluation.instanceId,
    serviceId: evaluation.serviceId,
    appName: evaluation.appName ?? evaluation.serviceName,
    status: evaluation.status,
    reminderMode: evaluation.reminderMode,
    webhookUnlockUrl: evaluation.webhookUnlockUrl,
    event,
  });
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function postUnlockOnce(
  safeUrl: string,
  payload: string,
  headers: Record<string, string>
): Promise<{ ok: boolean; statusCode?: number; retryable: boolean; reason?: string }> {
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), 5000);
  try {
    const res = await fetch(safeUrl, {
      method: "POST",
      headers,
      body: payload,
      signal: controller.signal,
    });
    return {
      ok: res.ok,
      statusCode: res.status,
      retryable: res.status >= 500,
      ...(res.ok ? {} : { reason: `http_${res.status}` }),
    };
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "webhook_request_failed";
    return {
      ok: false,
      retryable: true,
      reason: message,
    };
  } finally {
    clearTimeout(timeoutId);
  }
}

/**
 * Non-blocking signed POST to the client application's unlock webhook
 * so it flushes cached lock state immediately upon payment settlement or override.
 * Signs `${timestamp}.${nonce}.${rawJsonBody}` using global `LICENSE_WEBHOOK_SECRET`.
 * Retries once after 500ms on network error or 5xx responses only. Never throws.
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

  const timestamp = String(Math.floor(Date.now() / 1000));
  const nonce = crypto.randomBytes(16).toString("hex");
  const event: LicenseWebhookEvent =
    instance.event ?? (instance.status === "SUSPENDED" ? "license.status_changed" : "license.unlocked");
  const payload = JSON.stringify({
    event,
    instanceId: instance.id,
    serviceId: instance.serviceId,
    appName: instance.appName,
    status: instance.status,
    ...(instance.reminderMode ? { reminderMode: instance.reminderMode } : {}),
    locked: instance.status === "SUSPENDED",
    timestamp: new Date().toISOString(),
  });

  const signature = `sha256=${hmacSha256Hex(signingSecret, `${timestamp}.${nonce}.${payload}`)}`;
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    "X-CNIT-Event": event,
    "X-CNIT-Timestamp": timestamp,
    "X-CNIT-Nonce": nonce,
    "X-CNIT-Signature": signature,
  };

  let attemptResult = await postUnlockOnce(safeUrl, payload, headers);
  if (!attemptResult.ok && attemptResult.retryable) {
    await sleep(500);
    attemptResult = await postUnlockOnce(safeUrl, payload, headers);
  }

  if (!attemptResult.ok) {
    console.warn(
      `[license-unlock-webhook] Failed calling ${safeUrl} for instance ${instance.id}: ${attemptResult.reason ?? `HTTP ${attemptResult.statusCode ?? "unknown"}`}`
    );
  }

  return {
    triggered: true,
    ok: attemptResult.ok,
    ...(attemptResult.statusCode !== undefined ? { statusCode: attemptResult.statusCode } : {}),
    ...(attemptResult.reason ? { reason: attemptResult.reason } : {}),
  };
}
