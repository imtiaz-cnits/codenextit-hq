import { prisma } from "../prisma";
import { isPrismaUniqueError } from "../billing/helpers";

export type NotificationChannel = "SMS" | "EMAIL" | "WHATSAPP" | "IN_APP";
export type NotificationEntityType = "INVOICE" | "LICENSE" | "DOMAIN" | "REMINDER" | "PAYMENT";

export interface DispatchBillingNotificationInput {
  idempotencyKey: string;
  channel: NotificationChannel;
  recipient: string;
  subject: string;
  message: string;
  entityType: NotificationEntityType;
  entityId: string;
  link?: string;
  recipientUserId?: string;
  inAppType?: "info" | "warning" | "success" | "error";
}

export interface DispatchBillingNotificationResult {
  status: "SENT" | "FAILED" | "SKIPPED";
  alreadySent: boolean;
  logId?: string;
  errorMessage?: string;
}

async function sendViaHttpAdapter(
  endpointUrl: string,
  headers: Record<string, string>,
  body: Record<string, unknown>
): Promise<{ ok: boolean; error?: string }> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 5000);
  try {
    const res = await fetch(endpointUrl, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        ...headers,
      },
      body: JSON.stringify(body),
      signal: controller.signal,
    });
    if (!res.ok) {
      return { ok: false, error: `Gateway responded with HTTP ${res.status}` };
    }
    return { ok: true };
  } catch (err: unknown) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : "Notification transport failed",
    };
  } finally {
    clearTimeout(timeout);
  }
}

async function dispatchInAppNotification(
  input: DispatchBillingNotificationInput
): Promise<{ status: "SENT" | "SKIPPED"; errorMessage?: string }> {
  if (input.recipientUserId) {
    await prisma.notification.create({
      data: {
        userId: input.recipientUserId,
        title: input.subject.slice(0, 191),
        body: input.message,
        type: input.inAppType ?? "info",
        link: input.link ?? null,
      },
    });
    return { status: "SENT" };
  }

  if (input.recipient === "ADMINS") {
    const adminRoles = await prisma.userRole.findMany({
      where: {
        role: { slug: { in: ["super_admin", "admin"] } },
        user: { isActive: true },
      },
      select: { userId: true },
    });

    const uniqueUserIds = Array.from(new Set(adminRoles.map((r) => r.userId)));
    if (uniqueUserIds.length === 0) {
      return { status: "SKIPPED", errorMessage: "No active admin recipients found" };
    }

    await prisma.notification.createMany({
      data: uniqueUserIds.map((userId) => ({
        userId,
        title: input.subject.slice(0, 191),
        body: input.message,
        type: input.inAppType ?? "info",
        link: input.link ?? null,
      })),
    });

    return { status: "SENT" };
  }

  return { status: "SKIPPED", errorMessage: "No IN_APP user recipient specified" };
}

/**
 * Pluggable, strictly idempotent notification dispatcher.
 * Checks `NotificationLog.idempotencyKey` first so duplicate alerts are never sent,
 * and records every outcome (`SENT | FAILED | SKIPPED`) in `notification_logs`.
 */
export async function sendBillingNotification(
  input: DispatchBillingNotificationInput
): Promise<DispatchBillingNotificationResult> {
  const existing = await prisma.notificationLog.findUnique({
    where: { idempotencyKey: input.idempotencyKey },
    select: { id: true, status: true },
  });

  if (existing) {
    return {
      status: existing.status === "SENT" ? "SENT" : "SKIPPED",
      alreadySent: true,
      logId: existing.id,
    };
  }

  let outcomeStatus: "SENT" | "FAILED" | "SKIPPED" = "SKIPPED";
  let errorMessage: string | undefined;
  let persistLog = true;

  try {
    if (input.channel === "IN_APP") {
      const res = await dispatchInAppNotification(input);
      outcomeStatus = res.status;
      errorMessage = res.errorMessage;
    } else if (input.channel === "SMS") {
      const smsUrl = process.env.SMS_GATEWAY_URL?.trim();
      const smsApiKey = process.env.SMS_GATEWAY_API_KEY?.trim();
      const smsSenderId = process.env.SMS_SENDER_ID?.trim() || "CodeNextIT";

      if (!input.recipient.trim()) {
        outcomeStatus = "SKIPPED";
        errorMessage = "Missing recipient phone number";
      } else if (!smsUrl || !smsApiKey) {
        // Do not poison the idempotencyKey while external gateway env vars are unset
        outcomeStatus = "SKIPPED";
        persistLog = false;
        errorMessage = "SMS gateway not configured (set SMS_GATEWAY_URL and SMS_GATEWAY_API_KEY)";
      } else {
        const res = await sendViaHttpAdapter(
          smsUrl,
          { Authorization: `Bearer ${smsApiKey}` },
          {
            apiKey: smsApiKey,
            senderId: smsSenderId,
            to: input.recipient.trim(),
            message: input.message,
          }
        );
        outcomeStatus = res.ok ? "SENT" : "FAILED";
        errorMessage = res.error;
      }
    } else if (input.channel === "EMAIL") {
      const emailWebhookUrl = process.env.EMAIL_WEBHOOK_URL?.trim();
      const emailApiKey = process.env.EMAIL_WEBHOOK_API_KEY?.trim();

      if (!input.recipient.trim()) {
        outcomeStatus = "SKIPPED";
        errorMessage = "Missing recipient email address";
      } else if (!emailWebhookUrl) {
        // Do not poison the idempotencyKey while external email webhook env var is unset
        outcomeStatus = "SKIPPED";
        persistLog = false;
        errorMessage = "Email adapter not configured (set EMAIL_WEBHOOK_URL)";
      } else {
        const headers: Record<string, string> = emailApiKey
          ? { Authorization: `Bearer ${emailApiKey}` }
          : {};
        const res = await sendViaHttpAdapter(emailWebhookUrl, headers, {
          to: input.recipient.trim(),
          subject: input.subject,
          text: input.message,
          entityType: input.entityType,
          entityId: input.entityId,
        });
        outcomeStatus = res.ok ? "SENT" : "FAILED";
        errorMessage = res.error;
      }
    } else if (input.channel === "WHATSAPP") {
      const waUrl = process.env.WHATSAPP_WEBHOOK_URL?.trim();
      const waApiKey = process.env.WHATSAPP_WEBHOOK_API_KEY?.trim();

      if (!input.recipient.trim()) {
        outcomeStatus = "SKIPPED";
        errorMessage = "Missing recipient WhatsApp number";
      } else if (!waUrl) {
        // Do not poison the idempotencyKey while external WhatsApp webhook env var is unset
        outcomeStatus = "SKIPPED";
        persistLog = false;
        errorMessage = "WhatsApp adapter not configured (set WHATSAPP_WEBHOOK_URL)";
      } else {
        const headers: Record<string, string> = waApiKey
          ? { Authorization: `Bearer ${waApiKey}` }
          : {};
        const res = await sendViaHttpAdapter(waUrl, headers, {
          to: input.recipient.trim(),
          subject: input.subject,
          message: input.message,
        });
        outcomeStatus = res.ok ? "SENT" : "FAILED";
        errorMessage = res.error;
      }
    }
  } catch (err: unknown) {
    outcomeStatus = "FAILED";
    errorMessage = err instanceof Error ? err.message : "Unexpected notification error";
  }

  if (!persistLog) {
    return {
      status: outcomeStatus,
      alreadySent: false,
      errorMessage,
    };
  }

  try {
    const log = await prisma.notificationLog.create({
      data: {
        idempotencyKey: input.idempotencyKey,
        channel: input.channel,
        recipient: input.recipient.slice(0, 191) || "unknown",
        entityType: input.entityType,
        entityId: input.entityId,
        status: outcomeStatus,
        errorMessage: errorMessage ?? null,
      },
      select: { id: true },
    });

    return {
      status: outcomeStatus,
      alreadySent: false,
      logId: log.id,
      errorMessage,
    };
  } catch (err: unknown) {
    if (isPrismaUniqueError(err)) {
      return {
        status: "SKIPPED",
        alreadySent: true,
      };
    }
    throw err;
  }
}
