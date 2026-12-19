"use server";

import { revalidatePath } from "next/cache";
import type { LicenseStatus } from "@prisma/client";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requireModule } from "@/lib/rbac";
import {
  formatDateOnlyIso,
  generateLicenseKey,
  hashSha256,
  parseIsoDateOnly,
  serializeDecimal,
  toMoney,
  validateWebhookUrl,
} from "@/lib/billing/helpers";
import {
  evaluateServiceLicenseState,
  triggerLicenseUnlockWebhook,
  type LicenseEvaluationResult,
  type UnlockWebhookResult,
} from "@/lib/billing/license-engine";
import { fail, formatZodError, handleActionError, ok, type ActionResult } from "./_result";

const createSoftwareInstanceSchema = z.object({
  serviceId: z.string().uuid("Invalid service ID"),
  appName: z.string().trim().min(1, "Application name is required").max(191),
  appDomain: z.string().trim().min(1, "Application domain is required").max(191),
  webhookUnlockUrl: z
    .string()
    .trim()
    .max(255)
    .optional()
    .nullable()
    .transform((v) => (v && v.length > 0 ? v : null)),
  webhookSecret: z
    .string()
    .trim()
    .max(191)
    .optional()
    .nullable()
    .transform((v) => (v && v.length > 0 ? v : null)),
  customLockMessage: z
    .string()
    .trim()
    .max(2000)
    .optional()
    .nullable()
    .transform((v) => (v && v.length > 0 ? v : null)),
});

const extendGraceSchema = z.object({
  instanceId: z.string().uuid("Invalid software instance ID"),
  manualOverrideUntil: z.string().trim().optional().nullable(),
  reason: z.string().trim().max(255).optional().nullable(),
});

const updateLicenseSettingsSchema = z.object({
  instanceId: z.string().uuid("Invalid software instance ID"),
  appName: z.string().trim().min(1).max(191).optional(),
  appDomain: z.string().trim().min(1).max(191).optional(),
  autoSuspendEnabled: z.boolean().optional(),
  graceDays: z.coerce.number().int().min(0).max(90).optional(),
  customLockMessage: z.string().trim().max(2000).optional().nullable(),
  webhookUnlockUrl: z
    .string()
    .trim()
    .max(255)
    .optional()
    .nullable()
    .transform((v) => (v && v.length > 0 ? v : null)),
  webhookSecret: z
    .string()
    .trim()
    .max(191)
    .optional()
    .nullable()
    .transform((v) => (v && v.length > 0 ? v : null)),
});

export interface SerializedSoftwareInstance {
  id: string;
  serviceId: string;
  serviceName: string;
  clientId: string;
  clientName: string;
  appName: string;
  appDomain: string;
  licenseKeyPrefix: string;
  webhookUnlockUrl: string | null;
  status: LicenseStatus;
  autoSuspendEnabled: boolean;
  graceDays: number;
  manualOverrideUntil: string | null;
  overrideReason: string | null;
  customLockMessage: string | null;
  lastPingAt: string | null;
  lastPingIp: string | null;
  appVersion: string | null;
  dueAmount: number;
  currency: string;
  overdueInvoicesCount: number;
  createdAt: string;
}

export async function listSoftwareInstances(): Promise<
  ActionResult<SerializedSoftwareInstance[]>
> {
  try {
    await requireModule("billing_licenses");

    const instances = await prisma.softwareInstance.findMany({
      orderBy: { createdAt: "desc" },
      include: {
        service: {
          select: {
            id: true,
            name: true,
            currency: true,
            graceDays: true,
            autoSuspendEnabled: true,
            clientId: true,
            client: { select: { name: true, companyName: true } },
            invoices: {
              where: { status: { in: ["SENT", "PARTIAL", "OVERDUE"] } },
              select: { totalAmount: true, paidAmount: true, status: true },
            },
          },
        },
      },
    });

    const data: SerializedSoftwareInstance[] = instances.map((inst) => {
      let dueAmount = 0;
      let overdueInvoicesCount = 0;
      for (const inv of inst.service.invoices) {
        const rem = toMoney(
          Math.max(0, serializeDecimal(inv.totalAmount) - serializeDecimal(inv.paidAmount))
        );
        dueAmount = toMoney(dueAmount + rem);
        if (inv.status === "OVERDUE" && rem > 0) overdueInvoicesCount += 1;
      }

      return {
        id: inst.id,
        serviceId: inst.serviceId,
        serviceName: inst.service.name,
        clientId: inst.service.clientId,
        clientName: inst.service.client.companyName || inst.service.client.name,
        appName: inst.appName,
        appDomain: inst.appDomain,
        licenseKeyPrefix: inst.licenseKeyPrefix,
        webhookUnlockUrl: inst.webhookUnlockUrl,
        status: inst.status,
        autoSuspendEnabled: inst.service.autoSuspendEnabled,
        graceDays: inst.service.graceDays,
        manualOverrideUntil: inst.manualOverrideUntil
          ? formatDateOnlyIso(inst.manualOverrideUntil)
          : null,
        overrideReason: inst.overrideReason,
        customLockMessage: inst.customLockMessage,
        lastPingAt: inst.lastPingAt ? inst.lastPingAt.toISOString() : null,
        lastPingIp: inst.lastPingIp,
        appVersion: inst.appVersion,
        dueAmount,
        currency: inst.service.currency,
        overdueInvoicesCount,
        createdAt: inst.createdAt.toISOString(),
      };
    });

    return ok(data);
  } catch (err: unknown) {
    return handleActionError(err, "Failed to list software licenses.");
  }
}

export async function createSoftwareInstance(
  rawInput: z.input<typeof createSoftwareInstanceSchema>
): Promise<
  ActionResult<{
    id: string;
    serviceId: string;
    appName: string;
    appDomain: string;
    licenseKeyPrefix: string;
    status: LicenseStatus;
    rawKey: string;
  }>
> {
  try {
    await requireModule("billing_licenses");
    const parsed = createSoftwareInstanceSchema.safeParse(rawInput);
    if (!parsed.success) return fail(formatZodError(parsed.error));

    const input = parsed.data;
    const safeWebhookUrl = input.webhookUnlockUrl
      ? validateWebhookUrl(input.webhookUnlockUrl)
      : null;

    const generated = generateLicenseKey();

    const created = await prisma.$transaction(async (tx) => {
      const service = await tx.clientService.findUnique({
        where: { id: input.serviceId },
        include: { softwareInstance: { select: { id: true } } },
      });

      if (!service) throw new Error("Client service not found.");
      if (service.softwareInstance) {
        throw new Error(
          "A SoftwareInstance license already exists for this service. Rotate its key instead."
        );
      }

      const instance = await tx.softwareInstance.create({
        data: {
          serviceId: service.id,
          appName: input.appName,
          appDomain: input.appDomain.toLowerCase(),
          licenseKeyPrefix: generated.prefix,
          licenseKeyHash: generated.hash,
          webhookUnlockUrl: safeWebhookUrl,
          webhookSecretHash: input.webhookSecret ? hashSha256(input.webhookSecret) : null,
          customLockMessage: input.customLockMessage,
          status: "ACTIVE",
        },
        select: {
          id: true,
          serviceId: true,
          appName: true,
          appDomain: true,
          licenseKeyPrefix: true,
          status: true,
        },
      });

      const evaluated = await evaluateServiceLicenseState(service.id, tx);

      return {
        ...instance,
        status: evaluated?.status ?? instance.status,
        rawKey: generated.rawKey,
      };
    });

    revalidatePath("/billing/licenses");
    revalidatePath("/billing/services");
    revalidatePath("/dashboard");
    return ok(created);
  } catch (err: unknown) {
    return handleActionError(err, "Failed to provision software license.");
  }
}

export async function rotateLicenseKey(
  instanceId: string
): Promise<ActionResult<{ id: string; licenseKeyPrefix: string; rawKey: string }>> {
  try {
    await requireModule("billing_licenses");
    const idCheck = z.string().uuid("Invalid software instance ID").safeParse(instanceId);
    if (!idCheck.success) return fail(formatZodError(idCheck.error));

    const existing = await prisma.softwareInstance.findUnique({
      where: { id: idCheck.data },
      select: { id: true },
    });
    if (!existing) return fail("Software instance not found.");

    const generated = generateLicenseKey();
    const updated = await prisma.softwareInstance.update({
      where: { id: existing.id },
      data: {
        licenseKeyPrefix: generated.prefix,
        licenseKeyHash: generated.hash,
      },
      select: { id: true, licenseKeyPrefix: true },
    });

    revalidatePath("/billing/licenses");
    return ok({
      id: updated.id,
      licenseKeyPrefix: updated.licenseKeyPrefix,
      rawKey: generated.rawKey,
    });
  } catch (err: unknown) {
    return handleActionError(err, "Failed to rotate license key.");
  }
}

export async function extendGraceOverride(
  instanceId: string,
  manualOverrideUntil: string | null,
  reason?: string | null
): Promise<
  ActionResult<{
    id: string;
    status: LicenseStatus;
    overrideUntil: string | null;
    unlockWebhookResult: UnlockWebhookResult | null;
  }>
> {
  try {
    await requireModule("billing_licenses");
    const parsed = extendGraceSchema.safeParse({ instanceId, manualOverrideUntil, reason });
    if (!parsed.success) return fail(formatZodError(parsed.error));

    const overrideDate = parsed.data.manualOverrideUntil
      ? parseIsoDateOnly(parsed.data.manualOverrideUntil)
      : null;

    const evaluated = await prisma.$transaction(async (tx) => {
      const existing = await tx.softwareInstance.findUnique({
        where: { id: parsed.data.instanceId },
        select: { id: true, serviceId: true },
      });
      if (!existing) throw new Error("Software instance not found.");

      await tx.softwareInstance.update({
        where: { id: existing.id },
        data: {
          manualOverrideUntil: overrideDate,
          overrideReason: overrideDate ? (parsed.data.reason || "Admin grace override") : null,
        },
      });

      return evaluateServiceLicenseState(existing.serviceId, tx);
    });

    if (!evaluated || !evaluated.instanceId) {
      return fail("Failed to evaluate license state.");
    }

    let unlockWebhookResult: UnlockWebhookResult | null = null;
    const unlocked =
      (evaluated.previousStatus === "SUSPENDED" || evaluated.previousStatus === "GRACE") &&
      (evaluated.status === "ACTIVE" || evaluated.status === "WARNING");

    if (unlocked) {
      unlockWebhookResult = await triggerLicenseUnlockWebhook({
        id: evaluated.instanceId,
        serviceId: evaluated.serviceId,
        appName: evaluated.appName ?? evaluated.serviceName,
        status: evaluated.status,
        webhookUnlockUrl: evaluated.webhookUnlockUrl,
        webhookSecretHash: evaluated.webhookSecretHash,
      });
    }

    revalidatePath("/billing/licenses");
    revalidatePath("/dashboard");
    return ok({
      id: evaluated.instanceId,
      status: evaluated.status,
      overrideUntil: evaluated.overrideUntil,
      unlockWebhookResult,
    });
  } catch (err: unknown) {
    return handleActionError(err, "Failed to update grace override.");
  }
}

export async function updateLicenseSettings(
  rawInput: z.input<typeof updateLicenseSettingsSchema>
): Promise<ActionResult<{ id: string; status: LicenseStatus }>> {
  try {
    await requireModule("billing_licenses");
    const parsed = updateLicenseSettingsSchema.safeParse(rawInput);
    if (!parsed.success) return fail(formatZodError(parsed.error));

    const input = parsed.data;
    const safeWebhookUrl =
      input.webhookUnlockUrl !== undefined
        ? input.webhookUnlockUrl
          ? validateWebhookUrl(input.webhookUnlockUrl)
          : null
        : undefined;

    const evaluated = await prisma.$transaction(async (tx) => {
      const existing = await tx.softwareInstance.findUnique({
        where: { id: input.instanceId },
        select: { id: true, serviceId: true },
      });
      if (!existing) throw new Error("Software instance not found.");

      const updates: Promise<unknown>[] = [
        tx.softwareInstance.update({
          where: { id: existing.id },
          data: {
            ...(input.appName !== undefined ? { appName: input.appName } : {}),
            ...(input.appDomain !== undefined
              ? { appDomain: input.appDomain.toLowerCase() }
              : {}),
            ...(input.customLockMessage !== undefined
              ? { customLockMessage: input.customLockMessage }
              : {}),
            ...(safeWebhookUrl !== undefined ? { webhookUnlockUrl: safeWebhookUrl } : {}),
            ...(input.webhookSecret !== undefined
              ? {
                  webhookSecretHash: input.webhookSecret
                    ? hashSha256(input.webhookSecret)
                    : null,
                }
              : {}),
          },
        }),
      ];

      if (input.autoSuspendEnabled !== undefined || input.graceDays !== undefined) {
        updates.push(
          tx.clientService.update({
            where: { id: existing.serviceId },
            data: {
              ...(input.autoSuspendEnabled !== undefined
                ? { autoSuspendEnabled: input.autoSuspendEnabled }
                : {}),
              ...(input.graceDays !== undefined ? { graceDays: input.graceDays } : {}),
            },
          })
        );
      }

      await Promise.all(updates);
      return evaluateServiceLicenseState(existing.serviceId, tx);
    });

    if (!evaluated || !evaluated.instanceId) {
      return fail("Failed to evaluate updated license state.");
    }

    revalidatePath("/billing/licenses");
    revalidatePath("/billing/services");
    revalidatePath("/dashboard");
    return ok({ id: evaluated.instanceId, status: evaluated.status });
  } catch (err: unknown) {
    return handleActionError(err, "Failed to update license settings.");
  }
}

export async function syncInstanceLicenseNow(
  instanceId: string,
  fireUnlockWebhook: boolean = false
): Promise<
  ActionResult<{
    evaluation: Omit<LicenseEvaluationResult, "webhookSecretHash">;
    unlockWebhookResult: UnlockWebhookResult | null;
  }>
> {
  try {
    await requireModule("billing_licenses");
    const idCheck = z.string().uuid("Invalid software instance ID").safeParse(instanceId);
    if (!idCheck.success) return fail(formatZodError(idCheck.error));

    const existing = await prisma.softwareInstance.findUnique({
      where: { id: idCheck.data },
      select: { id: true, serviceId: true },
    });
    if (!existing) return fail("Software instance not found.");

    const evaluated = await evaluateServiceLicenseState(existing.serviceId);
    if (!evaluated || !evaluated.instanceId) {
      return fail("Failed to sync license state.");
    }

    let unlockWebhookResult: UnlockWebhookResult | null = null;
    const transitionedUnlocked =
      (evaluated.previousStatus === "SUSPENDED" || evaluated.previousStatus === "GRACE") &&
      (evaluated.status === "ACTIVE" || evaluated.status === "WARNING");

    if (
      (fireUnlockWebhook || transitionedUnlocked) &&
      evaluated.status !== "SUSPENDED" &&
      evaluated.webhookUnlockUrl
    ) {
      unlockWebhookResult = await triggerLicenseUnlockWebhook({
        id: evaluated.instanceId,
        serviceId: evaluated.serviceId,
        appName: evaluated.appName ?? evaluated.serviceName,
        status: evaluated.status,
        webhookUnlockUrl: evaluated.webhookUnlockUrl,
        webhookSecretHash: evaluated.webhookSecretHash,
      });
    }

    revalidatePath("/billing/licenses");
    revalidatePath("/dashboard");

    const { webhookSecretHash: _secretOmitted, ...safeEval } = evaluated;
    return ok({
      evaluation: safeEval,
      unlockWebhookResult,
    });
  } catch (err: unknown) {
    return handleActionError(err, "Failed to sync software license.");
  }
}
