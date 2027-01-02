"use server";

import type { BillingCycle, BillingType, InstallmentStatus, InstallmentTrigger, ServiceStatus } from "@prisma/client";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requireModule } from "@/lib/rbac";
import {
  formatDateOnlyIso,
  parseIsoDateOnly,
  serializeDecimal,
  toMoney,
  toPrismaDecimal,
} from "@/lib/billing/helpers";
import {
  createInvoiceFromInstallment,
  createInvoiceFromService,
  type InvoiceGenerationResult,
} from "@/lib/billing/invoice-engine";
import {
  evaluateServiceLicenseState,
  maybeTriggerStatusSyncWebhookForEval,
} from "@/lib/billing/license-engine";
import { revalidateBillingSuite } from "@/lib/billing/revalidate";
import { fail, formatZodError, handleActionError, ok, type ActionResult } from "./_result";

const BILLING_TYPE_VALUES = ["ONE_TIME", "INSTALLMENT", "RECURRING"] as const;
const BILLING_CYCLE_VALUES = ["MONTHLY", "QUARTERLY", "HALF_YEARLY", "YEARLY"] as const;
const SERVICE_STATUS_VALUES = ["ACTIVE", "PAUSED", "COMPLETED", "CANCELLED"] as const;
const INSTALLMENT_TRIGGER_VALUES = ["DATE", "MILESTONE"] as const;

const installmentDraftSchema = z.object({
  title: z.string().trim().min(1, "Installment title is required").max(191),
  amount: z.coerce.number().positive("Installment amount must be greater than 0"),
  triggerType: z.enum(INSTALLMENT_TRIGGER_VALUES).default("DATE"),
  dueDate: z.string().trim().optional().nullable(),
});

const createServiceSchema = z
  .object({
    clientId: z.string().uuid("Invalid client ID"),
    name: z.string().trim().min(1, "Service name is required").max(191),
    serviceType: z.string().trim().min(1, "Service type is required").max(80),
    billingType: z.enum(BILLING_TYPE_VALUES),
    billingCycle: z.enum(BILLING_CYCLE_VALUES).optional().nullable(),
    currency: z
      .string()
      .trim()
      .transform((v) => v.toUpperCase())
      .refine((v) => v === "BDT", "Only BDT (৳) currency is supported.")
      .default("BDT"),
    amount: z.coerce.number().positive("Service amount must be greater than 0"),
    startDate: z.string().trim().min(8, "Start date is required"),
    nextBillingDate: z.string().trim().optional().nullable(),
    autoInvoiceDaysBefore: z.coerce.number().int().min(0).max(60).default(5),
    graceDays: z.coerce.number().int().min(0).max(90).default(5),
    autoSuspendEnabled: z.boolean().default(true),
    installments: z.array(installmentDraftSchema).optional(),
  })
  .superRefine((val, ctx) => {
    if (val.billingType === "RECURRING" && !val.billingCycle) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["billingCycle"],
        message: "Billing cycle is required for RECURRING services.",
      });
    }
  });

const updateServiceSchema = z.object({
  id: z.string().uuid("Invalid service ID"),
  name: z.string().trim().min(1).max(191).optional(),
  serviceType: z.string().trim().min(1).max(80).optional(),
  billingCycle: z.enum(BILLING_CYCLE_VALUES).optional().nullable(),
  currency: z
    .string()
    .trim()
    .transform((v) => v.toUpperCase())
    .refine((v) => v === "BDT", "Only BDT (৳) currency is supported.")
    .optional(),
  amount: z.coerce.number().positive().optional(),
  nextBillingDate: z.string().trim().optional().nullable(),
  autoInvoiceDaysBefore: z.coerce.number().int().min(0).max(60).optional(),
  graceDays: z.coerce.number().int().min(0).max(90).optional(),
  autoSuspendEnabled: z.boolean().optional(),
  status: z.enum(SERVICE_STATUS_VALUES).optional(),
});

const addInstallmentSchema = installmentDraftSchema.extend({
  serviceId: z.string().uuid("Invalid service ID"),
});

const listServicesFilterSchema = z
  .object({
    clientId: z.string().uuid().optional(),
    status: z.enum(SERVICE_STATUS_VALUES).optional(),
    billingType: z.enum(BILLING_TYPE_VALUES).optional(),
  })
  .optional();

export interface SerializedInstallment {
  id: string;
  serviceId: string;
  sequenceNo: number;
  title: string;
  amount: number;
  triggerType: InstallmentTrigger;
  dueDate: string | null;
  status: InstallmentStatus;
  invoiceId: string | null;
  invoiceNumber: string | null;
}

export interface SerializedClientService {
  id: string;
  clientId: string;
  clientName: string;
  name: string;
  serviceType: string;
  billingType: BillingType;
  billingCycle: BillingCycle | null;
  currency: string;
  amount: number;
  startDate: string;
  nextBillingDate: string | null;
  autoInvoiceDaysBefore: number;
  graceDays: number;
  autoSuspendEnabled: boolean;
  status: ServiceStatus;
  invoicesCount: number;
  dueAmount: number;
  overdueInvoicesCount: number;
  latestInvoice: {
    id: string;
    invoiceNumber: string;
    status: string;
    totalAmount: number;
    paidAmount: number;
    dueAmount: number;
  } | null;
  softwareInstance: {
    id: string;
    appName: string;
    appDomain: string;
    status: string;
    licenseKeyPrefix: string;
  } | null;
  installments: SerializedInstallment[];
  createdAt: string;
}

export async function listClientServices(
  rawFilters?: z.input<typeof listServicesFilterSchema>
): Promise<ActionResult<SerializedClientService[]>> {
  try {
    await requireModule("billing_services");
    const parsed = listServicesFilterSchema.safeParse(rawFilters);
    if (!parsed.success) return fail(formatZodError(parsed.error));

    const services = await prisma.clientService.findMany({
      where: {
        ...(parsed.data?.clientId ? { clientId: parsed.data.clientId } : {}),
        ...(parsed.data?.status ? { status: parsed.data.status } : {}),
        ...(parsed.data?.billingType ? { billingType: parsed.data.billingType } : {}),
      },
      orderBy: { createdAt: "desc" },
      include: {
        client: { select: { name: true, companyName: true } },
        softwareInstance: {
          select: {
            id: true,
            appName: true,
            appDomain: true,
            status: true,
            licenseKeyPrefix: true,
          },
        },
        installments: {
          orderBy: { sequenceNo: "asc" },
          include: {
            invoice: { select: { invoiceNumber: true } },
          },
        },
        invoices: {
          where: { status: { not: "VOID" } },
          orderBy: { createdAt: "desc" },
          select: {
            id: true,
            invoiceNumber: true,
            status: true,
            totalAmount: true,
            paidAmount: true,
          },
        },
        _count: { select: { invoices: true } },
      },
    });

    const data: SerializedClientService[] = services.map((s) => {
      let dueAmount = 0;
      let overdueInvoicesCount = 0;
      for (const inv of s.invoices) {
        if (inv.status === "SENT" || inv.status === "PARTIAL" || inv.status === "OVERDUE") {
          const rem = toMoney(
            Math.max(0, serializeDecimal(inv.totalAmount) - serializeDecimal(inv.paidAmount))
          );
          dueAmount = toMoney(dueAmount + rem);
          if (inv.status === "OVERDUE" && rem > 0) overdueInvoicesCount += 1;
        }
      }
      return {
        id: s.id,
        clientId: s.clientId,
        clientName: s.client.companyName || s.client.name,
        name: s.name,
        serviceType: s.serviceType,
        billingType: s.billingType,
        billingCycle: s.billingCycle,
        currency: s.currency,
        amount: serializeDecimal(s.amount),
        startDate: formatDateOnlyIso(s.startDate),
        nextBillingDate: s.nextBillingDate ? formatDateOnlyIso(s.nextBillingDate) : null,
        autoInvoiceDaysBefore: s.autoInvoiceDaysBefore,
        graceDays: s.graceDays,
        autoSuspendEnabled: s.autoSuspendEnabled,
        status: s.status,
        invoicesCount: s._count.invoices,
        dueAmount,
        overdueInvoicesCount,
        latestInvoice: s.invoices[0]
          ? (() => {
              const inv = s.invoices[0];
              const total = serializeDecimal(inv.totalAmount);
              const paid = serializeDecimal(inv.paidAmount);
              return {
                id: inv.id,
                invoiceNumber: inv.invoiceNumber,
                status: inv.status,
                totalAmount: total,
                paidAmount: paid,
                dueAmount: Math.max(0, Number((total - paid).toFixed(2))),
              };
            })()
          : null,
        softwareInstance: s.softwareInstance
          ? {
              id: s.softwareInstance.id,
              appName: s.softwareInstance.appName,
              appDomain: s.softwareInstance.appDomain,
              status: s.softwareInstance.status,
              licenseKeyPrefix: s.softwareInstance.licenseKeyPrefix,
            }
          : null,
        installments: s.installments.map((inst) => ({
          id: inst.id,
          serviceId: inst.serviceId,
          sequenceNo: inst.sequenceNo,
          title: inst.title,
          amount: serializeDecimal(inst.amount),
          triggerType: inst.triggerType,
          dueDate: inst.dueDate ? formatDateOnlyIso(inst.dueDate) : null,
          status: inst.status,
          invoiceId: inst.invoiceId,
          invoiceNumber: inst.invoice?.invoiceNumber ?? null,
        })),
        createdAt: s.createdAt.toISOString(),
      };
    });

    return ok(data);
  } catch (err: unknown) {
    return handleActionError(err, "Failed to list client services.");
  }
}

export async function createClientService(
  rawInput: z.input<typeof createServiceSchema>
): Promise<ActionResult<{ id: string; name: string; installmentsCreated: number }>> {
  try {
    await requireModule("billing_services");
    const parsed = createServiceSchema.safeParse(rawInput);
    if (!parsed.success) return fail(formatZodError(parsed.error));

    const input = parsed.data;
    const startDate = parseIsoDateOnly(input.startDate);
    const nextBillingDate = input.nextBillingDate
      ? parseIsoDateOnly(input.nextBillingDate)
      : input.billingType === "RECURRING"
        ? startDate
        : null;

    const created = await prisma.$transaction(async (tx) => {
      const client = await tx.client.findUnique({
        where: { id: input.clientId },
        select: { id: true },
      });
      if (!client) {
        throw new Error("Selected client does not exist.");
      }

      const service = await tx.clientService.create({
        data: {
          clientId: input.clientId,
          name: input.name,
          serviceType: input.serviceType,
          billingType: input.billingType,
          billingCycle: input.billingType === "RECURRING" ? (input.billingCycle ?? null) : null,
          currency: "BDT",
          amount: toPrismaDecimal(input.amount),
          startDate,
          nextBillingDate,
          autoInvoiceDaysBefore: input.autoInvoiceDaysBefore,
          graceDays: input.graceDays,
          autoSuspendEnabled: input.autoSuspendEnabled,
          status: "ACTIVE",
        },
        select: { id: true, name: true },
      });

      const installments = input.installments ?? [];
      if (installments.length > 0) {
        await tx.projectInstallment.createMany({
          data: installments.map((inst, index) => ({
            serviceId: service.id,
            sequenceNo: index + 1,
            title: inst.title,
            amount: toPrismaDecimal(inst.amount),
            triggerType: inst.triggerType,
            dueDate: inst.dueDate ? parseIsoDateOnly(inst.dueDate) : null,
            status: "PENDING",
          })),
        });
      }

      return {
        id: service.id,
        name: service.name,
        installmentsCreated: installments.length,
      };
    });

    revalidateBillingSuite(["/clients"]);
    return ok(created);
  } catch (err: unknown) {
    return handleActionError(err, "Failed to create client service.");
  }
}

export async function updateClientService(
  rawInput: z.input<typeof updateServiceSchema>
): Promise<ActionResult<{ id: string; status: ServiceStatus }>> {
  try {
    await requireModule("billing_services");
    const parsed = updateServiceSchema.safeParse(rawInput);
    if (!parsed.success) return fail(formatZodError(parsed.error));

    const { id, nextBillingDate, amount, ...rest } = parsed.data;

    const updated = await prisma.$transaction(async (tx) => {
      const existing = await tx.clientService.findUnique({
        where: { id },
        select: { id: true },
      });
      if (!existing) throw new Error("Client service not found.");

      const service = await tx.clientService.update({
        where: { id },
        data: {
          ...rest,
          ...(amount !== undefined ? { amount: toPrismaDecimal(amount) } : {}),
          ...(nextBillingDate !== undefined
            ? {
                nextBillingDate: nextBillingDate ? parseIsoDateOnly(nextBillingDate) : null,
              }
            : {}),
        },
        select: { id: true, status: true },
      });

      let licenseEval = null;
      if (rest.graceDays !== undefined || rest.autoSuspendEnabled !== undefined) {
        licenseEval = await evaluateServiceLicenseState(service.id, tx);
      }

      return { service, licenseEval };
    });

    await maybeTriggerStatusSyncWebhookForEval(updated.licenseEval);

    revalidateBillingSuite(["/clients"]);
    return ok(updated.service);
  } catch (err: unknown) {
    return handleActionError(err, "Failed to update client service.");
  }
}

export async function addProjectInstallment(
  rawInput: z.input<typeof addInstallmentSchema>
): Promise<ActionResult<SerializedInstallment>> {
  try {
    await requireModule("billing_services");
    const parsed = addInstallmentSchema.safeParse(rawInput);
    if (!parsed.success) return fail(formatZodError(parsed.error));

    const input = parsed.data;

    const created = await prisma.$transaction(async (tx) => {
      const [service, latest] = await Promise.all([
        tx.clientService.findUnique({
          where: { id: input.serviceId },
          select: { id: true },
        }),
        tx.projectInstallment.findFirst({
          where: { serviceId: input.serviceId },
          orderBy: { sequenceNo: "desc" },
          select: { sequenceNo: true },
        }),
      ]);

      if (!service) throw new Error("Client service not found.");

      return tx.projectInstallment.create({
        data: {
          serviceId: input.serviceId,
          sequenceNo: (latest?.sequenceNo ?? 0) + 1,
          title: input.title,
          amount: toPrismaDecimal(input.amount),
          triggerType: input.triggerType,
          dueDate: input.dueDate ? parseIsoDateOnly(input.dueDate) : null,
          status: "PENDING",
        },
      });
    });

    revalidateBillingSuite();
    return ok({
      id: created.id,
      serviceId: created.serviceId,
      sequenceNo: created.sequenceNo,
      title: created.title,
      amount: serializeDecimal(created.amount),
      triggerType: created.triggerType,
      dueDate: created.dueDate ? formatDateOnlyIso(created.dueDate) : null,
      status: created.status,
      invoiceId: created.invoiceId,
      invoiceNumber: null,
    });
  } catch (err: unknown) {
    return handleActionError(err, "Failed to add project installment.");
  }
}

export async function generateInstallmentInvoiceNow(
  installmentId: string
): Promise<ActionResult<InvoiceGenerationResult>> {
  try {
    const ctx = await requireModule("billing_services");
    const idCheck = z.string().uuid("Invalid installment ID").safeParse(installmentId);
    if (!idCheck.success) return fail(formatZodError(idCheck.error));

    const result = await createInvoiceFromInstallment(idCheck.data, ctx.userId);
    const evalRes = result.invoice.serviceId
      ? await evaluateServiceLicenseState(result.invoice.serviceId)
      : null;
    await maybeTriggerStatusSyncWebhookForEval(evalRes);

    revalidateBillingSuite();
    return ok(result);
  } catch (err: unknown) {
    return handleActionError(err, "Failed to generate installment invoice.");
  }
}

export async function generateServiceInvoiceNow(
  serviceId: string,
  billingDate?: string
): Promise<ActionResult<InvoiceGenerationResult>> {
  try {
    const ctx = await requireModule("billing_services");
    const idCheck = z.string().uuid("Invalid service ID").safeParse(serviceId);
    if (!idCheck.success) return fail(formatZodError(idCheck.error));

    const parsedDate = billingDate ? parseIsoDateOnly(billingDate) : undefined;
    const result = await createInvoiceFromService(idCheck.data, parsedDate, ctx.userId);
    const evalRes = result.invoice.serviceId
      ? await evaluateServiceLicenseState(result.invoice.serviceId)
      : null;
    await maybeTriggerStatusSyncWebhookForEval(evalRes);

    revalidateBillingSuite();
    return ok(result);
  } catch (err: unknown) {
    return handleActionError(err, "Failed to generate service invoice.");
  }
}
