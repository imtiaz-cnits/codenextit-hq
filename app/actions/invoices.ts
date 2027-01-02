"use server";

import type { InvoiceStatus, PaymentMethod, PaymentSource, VerificationStatus } from "@prisma/client";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requireClientPortal, requireModule } from "@/lib/rbac";
import {
  addBillingCycle,
  formatDateOnlyIso,
  generateNextInvoiceNumber,
  isPrismaUniqueError,
  parseIsoDateOnly,
  serializeDecimal,
  toMoney,
  toPrismaDecimal,
  type DbClient,
} from "@/lib/billing/helpers";
import {
  evaluateServiceLicenseState,
  maybeTriggerStatusSyncWebhookForEval,
  type LicenseEvaluationResult,
} from "@/lib/billing/license-engine";
import { revalidateBillingSuite } from "@/lib/billing/revalidate";
import { fail, formatZodError, handleActionError, ok, type ActionResult } from "./_result";

const INVOICE_STATUS_VALUES = ["DRAFT", "SENT", "PARTIAL", "PAID", "OVERDUE", "VOID"] as const;

const listInvoicesFilterSchema = z
  .object({
    clientId: z.string().uuid().optional(),
    serviceId: z.string().uuid().optional(),
    status: z.enum(INVOICE_STATUS_VALUES).optional(),
    search: z.string().trim().max(120).optional(),
  })
  .optional();

const invoiceItemInputSchema = z.object({
  description: z.string().trim().min(1, "Item description is required").max(255),
  quantity: z.coerce.number().positive("Quantity must be greater than 0"),
  unitPrice: z.coerce.number().min(0, "Unit price cannot be negative"),
});

const createManualInvoiceSchema = z.object({
  clientId: z.string().uuid("Invalid client ID"),
  serviceId: z.string().uuid("Invalid service ID").optional().nullable(),
  projectId: z.string().uuid("Invalid project ID").optional().nullable(),
  title: z.string().trim().min(1, "Invoice title is required").max(191),
  currency: z
    .string()
    .trim()
    .transform((v) => v.toUpperCase())
    .refine((v) => v === "BDT", "Only BDT (৳) currency is supported.")
    .default("BDT"),
  discount: z.coerce.number().min(0).default(0),
  taxRate: z.coerce.number().min(0).max(100).default(0),
  issueDate: z.string().trim().min(8, "Issue date is required"),
  dueDate: z.string().trim().min(8, "Due date is required"),
  status: z.enum(["DRAFT", "SENT"]).default("SENT"),
  advanceBillingCycle: z.boolean().optional().default(true),
  notes: z.string().trim().max(5000).optional().nullable(),
  items: z.array(invoiceItemInputSchema).min(1, "At least one invoice line item is required"),
});

async function tryMatchRecurringCycleRollover(
  tx: DbClient,
  params: {
    service: {
      id: string;
      billingType: string;
      billingCycle: "MONTHLY" | "QUARTERLY" | "HALF_YEARLY" | "YEARLY" | null;
      nextBillingDate: Date | null;
    } | null;
    existingIdempotencyKey: string | null;
    dueDate: Date;
    status: InvoiceStatus;
    advanceBillingCycle: boolean;
  }
): Promise<{ idempotencyKey: string; nextBillingDate: Date } | null> {
  const { service, existingIdempotencyKey, dueDate, status, advanceBillingCycle } = params;
  if (
    !advanceBillingCycle ||
    !service ||
    service.billingType !== "RECURRING" ||
    !service.billingCycle ||
    !service.nextBillingDate ||
    status === "DRAFT" ||
    existingIdempotencyKey
  ) {
    return null;
  }

  const dueIso = formatDateOnlyIso(dueDate);
  const nextIso = formatDateOnlyIso(service.nextBillingDate);
  if (dueIso !== nextIso) return null;

  const candidateKey = `sub_${service.id}_${dueIso.replace(/-/g, "_")}`;
  const conflict = await tx.invoice.findUnique({
    where: { idempotencyKey: candidateKey },
    select: { id: true },
  });
  if (conflict) return null;

  return {
    idempotencyKey: candidateKey,
    nextBillingDate: addBillingCycle(dueDate, service.billingCycle),
  };
}

const updateInvoiceSchema = createManualInvoiceSchema.extend({
  id: z.string().uuid("Invalid invoice ID"),
});

export interface DueStudioInvoiceOption {
  id: string;
  invoiceNumber: string;
  clientName: string;
  title: string;
  serviceName: string | null;
  currency: string;
  totalAmount: number;
  paidAmount: number;
  dueAmount: number;
  status: InvoiceStatus;
}

export interface InvoiceLineItemSuggestion {
  description: string;
  unitPrice: number;
  currency: string;
  source: "service" | "history";
}

export interface SerializedInvoiceListItem {
  id: string;
  invoiceNumber: string;
  title: string;
  clientId: string;
  clientName: string;
  serviceId: string | null;
  serviceName: string | null;
  currency: string;
  subtotal: number;
  discount: number;
  tax: number;
  totalAmount: number;
  paidAmount: number;
  dueAmount: number;
  issueDate: string;
  dueDate: string;
  status: InvoiceStatus;
  pendingPaymentsCount: number;
  createdAt: string;
}

export interface SerializedInvoiceDetail extends SerializedInvoiceListItem {
  taxRate: number;
  notes: string | null;
  paidAt: string | null;
  installment: {
    id: string;
    sequenceNo: number;
    title: string;
    status: string;
  } | null;
  client: {
    id: string;
    name: string;
    companyName: string;
    email: string | null;
    phone: string | null;
    address: string | null;
    vatBin: string | null;
  };
  items: Array<{
    id: string;
    description: string;
    quantity: number;
    unitPrice: number;
    lineTotal: number;
    position: number;
  }>;
  payments: Array<{
    id: string;
    amount: number;
    currency: string;
    method: PaymentMethod;
    source: PaymentSource;
    verificationStatus: VerificationStatus;
    trxId: string | null;
    senderAccount: string | null;
    proofFileId: string | null;
    proofUrl: string | null;
    paidAt: string;
    verifiedAt: string | null;
    rejectionReason: string | null;
    notes: string | null;
  }>;
}

export interface SerializedClientPortalInvoice {
  id: string;
  invoiceNumber: string;
  title: string;
  serviceName: string | null;
  currency: string;
  subtotal: number;
  discount: number;
  taxRate: number;
  tax: number;
  totalAmount: number;
  paidAmount: number;
  dueAmount: number;
  issueDate: string;
  dueDate: string;
  paidAt: string | null;
  notes: string | null;
  status: InvoiceStatus;
  items: Array<{
    id: string;
    description: string;
    quantity: number;
    unitPrice: number;
    lineTotal: number;
  }>;
  payments: Array<{
    id: string;
    amount: number;
    currency: string;
    method: PaymentMethod;
    source: PaymentSource;
    verificationStatus: VerificationStatus;
    trxId: string | null;
    proofUrl: string | null;
    paidAt: string;
    rejectionReason: string | null;
  }>;
}

export async function listInvoices(
  rawFilters?: z.input<typeof listInvoicesFilterSchema>
): Promise<ActionResult<SerializedInvoiceListItem[]>> {
  try {
    await requireModule("finance_invoices");
    const parsed = listInvoicesFilterSchema.safeParse(rawFilters);
    if (!parsed.success) return fail(formatZodError(parsed.error));

    const f = parsed.data;

    const invoices = await prisma.invoice.findMany({
      where: {
        ...(f?.clientId ? { clientId: f.clientId } : {}),
        ...(f?.serviceId ? { serviceId: f.serviceId } : {}),
        ...(f?.status ? { status: f.status } : {}),
        ...(f?.search
          ? {
              OR: [
                { invoiceNumber: { contains: f.search } },
                { title: { contains: f.search } },
                { client: { companyName: { contains: f.search } } },
                { client: { name: { contains: f.search } } },
              ],
            }
          : {}),
      },
      orderBy: { createdAt: "desc" },
      include: {
        client: { select: { name: true, companyName: true } },
        service: { select: { name: true } },
        _count: {
          select: {
            payments: { where: { verificationStatus: "PENDING" } },
          },
        },
      },
    });

    const data: SerializedInvoiceListItem[] = invoices.map((inv) => {
      const totalAmount = serializeDecimal(inv.totalAmount);
      const paidAmount = serializeDecimal(inv.paidAmount);
      return {
        id: inv.id,
        invoiceNumber: inv.invoiceNumber,
        title: inv.title,
        clientId: inv.clientId,
        clientName: inv.client.companyName || inv.client.name,
        serviceId: inv.serviceId,
        serviceName: inv.service?.name ?? null,
        currency: inv.currency,
        subtotal: serializeDecimal(inv.subtotal),
        discount: serializeDecimal(inv.discount),
        tax: serializeDecimal(inv.tax),
        totalAmount,
        paidAmount,
        dueAmount: toMoney(Math.max(0, totalAmount - paidAmount)),
        issueDate: formatDateOnlyIso(inv.issueDate),
        dueDate: formatDateOnlyIso(inv.dueDate),
        status: inv.status,
        pendingPaymentsCount: inv._count.payments,
        createdAt: inv.createdAt.toISOString(),
      };
    });

    return ok(data);
  } catch (err: unknown) {
    return handleActionError(err, "Failed to list invoices.");
  }
}

export async function getInvoiceDetail(
  invoiceId: string
): Promise<ActionResult<SerializedInvoiceDetail>> {
  try {
    await requireModule("finance_invoices");
    const idCheck = z.string().uuid("Invalid invoice ID").safeParse(invoiceId);
    if (!idCheck.success) return fail(formatZodError(idCheck.error));

    const inv = await prisma.invoice.findUnique({
      where: { id: idCheck.data },
      include: {
        client: {
          select: {
            id: true,
            name: true,
            companyName: true,
            email: true,
            phone: true,
            address: true,
            vatBin: true,
          },
        },
        service: { select: { name: true } },
        installment: {
          select: { id: true, sequenceNo: true, title: true, status: true },
        },
        items: { orderBy: { position: "asc" } },
        payments: { orderBy: { createdAt: "desc" } },
      },
    });

    if (!inv) return fail("Invoice not found.");

    const totalAmount = serializeDecimal(inv.totalAmount);
    const paidAmount = serializeDecimal(inv.paidAmount);

    return ok({
      id: inv.id,
      invoiceNumber: inv.invoiceNumber,
      title: inv.title,
      clientId: inv.clientId,
      clientName: inv.client.companyName || inv.client.name,
      serviceId: inv.serviceId,
      serviceName: inv.service?.name ?? null,
      currency: inv.currency,
      subtotal: serializeDecimal(inv.subtotal),
      discount: serializeDecimal(inv.discount),
      taxRate: serializeDecimal(inv.taxRate),
      tax: serializeDecimal(inv.tax),
      totalAmount,
      paidAmount,
      dueAmount: toMoney(Math.max(0, totalAmount - paidAmount)),
      issueDate: formatDateOnlyIso(inv.issueDate),
      dueDate: formatDateOnlyIso(inv.dueDate),
      paidAt: inv.paidAt ? inv.paidAt.toISOString() : null,
      status: inv.status,
      notes: inv.notes,
      installment: inv.installment
        ? {
            id: inv.installment.id,
            sequenceNo: inv.installment.sequenceNo,
            title: inv.installment.title,
            status: inv.installment.status,
          }
        : null,
      pendingPaymentsCount: inv.payments.filter((p) => p.verificationStatus === "PENDING").length,
      createdAt: inv.createdAt.toISOString(),
      client: inv.client,
      items: inv.items.map((item) => {
        const quantity = serializeDecimal(item.quantity);
        const unitPrice = serializeDecimal(item.unitPrice);
        const rawLine = serializeDecimal(item.lineTotal);
        return {
          id: item.id,
          description: item.description,
          quantity,
          unitPrice,
          lineTotal: rawLine > 0 ? rawLine : toMoney(quantity * unitPrice),
          position: item.position,
        };
      }),
      payments: inv.payments.map((p) => ({
        id: p.id,
        amount: serializeDecimal(p.amount),
        currency: p.currency,
        method: p.method,
        source: p.source,
        verificationStatus: p.verificationStatus,
        trxId: p.trxId,
        senderAccount: p.senderAccount,
        proofFileId: p.proofFileId,
        proofUrl: p.proofFileId ? `/api/files/${p.proofFileId}` : null,
        paidAt: p.paidAt.toISOString(),
        verifiedAt: p.verifiedAt ? p.verifiedAt.toISOString() : null,
        rejectionReason: p.rejectionReason,
        notes: p.notes,
      })),
    });
  } catch (err: unknown) {
    return handleActionError(err, "Failed to fetch invoice details.");
  }
}

export async function createManualInvoice(
  rawInput: z.input<typeof createManualInvoiceSchema>
): Promise<
  ActionResult<{
    id: string;
    invoiceNumber: string;
    totalAmount: number;
    cycleAdvancedTo: string | null;
  }>
> {
  try {
    const ctx = await requireModule("finance_invoices");
    const parsed = createManualInvoiceSchema.safeParse(rawInput);
    if (!parsed.success) return fail(formatZodError(parsed.error));

    const input = parsed.data;
    const issueDate = parseIsoDateOnly(input.issueDate);
    const dueDate = parseIsoDateOnly(input.dueDate);

    const computedItems = input.items.map((item, idx) => {
      const lineTotal = toMoney(item.quantity * item.unitPrice);
      return {
        description: item.description,
        quantity: toPrismaDecimal(item.quantity),
        unitPrice: toPrismaDecimal(item.unitPrice),
        lineTotal: toPrismaDecimal(lineTotal),
        lineTotalNum: lineTotal,
        position: idx,
      };
    });

    const subtotal = toMoney(computedItems.reduce((sum, i) => sum + i.lineTotalNum, 0));
    const discount = toMoney(Math.min(input.discount, subtotal));
    const taxableBase = toMoney(Math.max(0, subtotal - discount));
    const tax = toMoney((taxableBase * input.taxRate) / 100);
    const totalAmount = toMoney(taxableBase + tax);

    if (totalAmount <= 0) {
      return fail("Invoice total amount must be greater than 0.");
    }

    let created: {
      id: string;
      invoiceNumber: string;
      totalAmount: number;
      cycleAdvancedTo: string | null;
      licenseEval: LicenseEvaluationResult | null;
    } | null = null;
    for (let attempt = 0; attempt < 5; attempt += 1) {
      try {
        created = await prisma.$transaction(async (tx) => {
          const [client, service, project] = await Promise.all([
            tx.client.findUnique({ where: { id: input.clientId }, select: { id: true } }),
            input.serviceId
              ? tx.clientService.findUnique({
                  where: { id: input.serviceId },
                  select: {
                    id: true,
                    clientId: true,
                    billingType: true,
                    billingCycle: true,
                    nextBillingDate: true,
                  },
                })
              : Promise.resolve(null),
            input.projectId
              ? tx.project.findUnique({
                  where: { id: input.projectId },
                  select: { id: true, clientId: true },
                })
              : Promise.resolve(null),
          ]);

          if (!client) throw new Error("Client not found.");
          if (input.serviceId && (!service || service.clientId !== input.clientId)) {
            throw new Error("Selected service does not belong to this client.");
          }
          if (input.projectId && (!project || (project.clientId && project.clientId !== input.clientId))) {
            throw new Error("Selected project does not belong to this client.");
          }

          const rollover = await tryMatchRecurringCycleRollover(tx, {
            service,
            existingIdempotencyKey: null,
            dueDate,
            status: input.status,
            advanceBillingCycle: input.advanceBillingCycle,
          });

          const invoiceNumber = await generateNextInvoiceNumber(tx, issueDate);

          const invoice = await tx.invoice.create({
            data: {
              invoiceNumber,
              ...(rollover ? { idempotencyKey: rollover.idempotencyKey } : {}),
              clientId: input.clientId,
              serviceId: input.serviceId ?? null,
              projectId: input.projectId ?? null,
              title: input.title,
              currency: "BDT",
              subtotal: toPrismaDecimal(subtotal),
              discount: toPrismaDecimal(discount),
              taxRate: toPrismaDecimal(input.taxRate),
              tax: toPrismaDecimal(tax),
              totalAmount: toPrismaDecimal(totalAmount),
              paidAmount: toPrismaDecimal(0),
              issueDate,
              dueDate,
              status: input.status,
              notes: input.notes ?? null,
              createdById: ctx.userId,
              items: {
                create: computedItems.map((ci) => ({
                  description: ci.description,
                  quantity: ci.quantity,
                  unitPrice: ci.unitPrice,
                  lineTotal: ci.lineTotal,
                  position: ci.position,
                })),
              },
            },
            select: { id: true, invoiceNumber: true },
          });

          if (rollover && service) {
            await tx.clientService.update({
              where: { id: service.id },
              data: { nextBillingDate: rollover.nextBillingDate },
            });
          }

          let licenseEval: LicenseEvaluationResult | null = null;
          if (input.serviceId) {
            licenseEval = await evaluateServiceLicenseState(input.serviceId, tx);
          }

          return {
            id: invoice.id,
            invoiceNumber: invoice.invoiceNumber,
            totalAmount,
            cycleAdvancedTo: rollover ? formatDateOnlyIso(rollover.nextBillingDate) : null,
            licenseEval,
          };
        });
        break;
      } catch (err: unknown) {
        if (isPrismaUniqueError(err) && attempt < 4) continue;
        throw err;
      }
    }
    if (!created) return fail("Failed to allocate unique invoice number.");

    await maybeTriggerStatusSyncWebhookForEval(created.licenseEval);

    revalidateBillingSuite();
    return ok({
      id: created.id,
      invoiceNumber: created.invoiceNumber,
      totalAmount: created.totalAmount,
      cycleAdvancedTo: created.cycleAdvancedTo,
    });
  } catch (err: unknown) {
    return handleActionError(err, "Failed to create invoice.");
  }
}

export async function updateInvoiceStatus(
  invoiceId: string,
  nextStatus: "SENT" | "VOID"
): Promise<ActionResult<{ id: string; status: InvoiceStatus }>> {
  try {
    await requireModule("finance_invoices");
    const parsed = z
      .object({
        invoiceId: z.string().uuid("Invalid invoice ID"),
        nextStatus: z.enum(["SENT", "VOID"]),
      })
      .safeParse({ invoiceId, nextStatus });
    if (!parsed.success) return fail(formatZodError(parsed.error));

    const updated = await prisma.$transaction(async (tx) => {
      const existing = await tx.invoice.findUnique({
        where: { id: parsed.data.invoiceId },
        include: {
          installment: { select: { id: true, status: true } },
        },
      });
      if (!existing) throw new Error("Invoice not found.");

      if (existing.status === "PAID") {
        throw new Error("Cannot change status of an already PAID invoice.");
      }
      if (parsed.data.nextStatus === "VOID" && serializeDecimal(existing.paidAmount) > 0) {
        throw new Error("Cannot VOID an invoice that already has verified payments.");
      }
      if (parsed.data.nextStatus === "SENT" && existing.status !== "DRAFT") {
        throw new Error("Only DRAFT invoices can be marked as SENT.");
      }

      const inv = await tx.invoice.update({
        where: { id: existing.id },
        data: { status: parsed.data.nextStatus },
        select: { id: true, status: true, serviceId: true },
      });

      if (parsed.data.nextStatus === "VOID" && existing.installment) {
        await tx.projectInstallment.update({
          where: { id: existing.installment.id },
          data: { status: "CANCELLED", invoiceId: null },
        });
      }

      let licenseEval = null;
      if (inv.serviceId) {
        licenseEval = await evaluateServiceLicenseState(inv.serviceId, tx);
      }

      return { id: inv.id, status: inv.status, licenseEval };
    });

    await maybeTriggerStatusSyncWebhookForEval(updated.licenseEval);

    revalidateBillingSuite([`/finance/invoices/${updated.id}/print`]);
    return ok({ id: updated.id, status: updated.status });
  } catch (err: unknown) {
    return handleActionError(err, "Failed to update invoice status.");
  }
}

export async function updateInvoice(
  rawInput: z.input<typeof updateInvoiceSchema>
): Promise<
  ActionResult<{
    id: string;
    invoiceNumber: string;
    totalAmount: number;
    status: InvoiceStatus;
    cycleAdvancedTo: string | null;
  }>
> {
  try {
    await requireModule("finance_invoices");
    const parsed = updateInvoiceSchema.safeParse(rawInput);
    if (!parsed.success) return fail(formatZodError(parsed.error));

    const input = parsed.data;
    const issueDate = parseIsoDateOnly(input.issueDate);
    const dueDate = parseIsoDateOnly(input.dueDate);

    const computedItems = input.items.map((item, idx) => {
      const lineTotal = toMoney(item.quantity * item.unitPrice);
      return {
        description: item.description,
        quantity: toPrismaDecimal(item.quantity),
        unitPrice: toPrismaDecimal(item.unitPrice),
        lineTotal: toPrismaDecimal(lineTotal),
        lineTotalNum: lineTotal,
        position: idx,
      };
    });

    const subtotal = toMoney(computedItems.reduce((sum, i) => sum + i.lineTotalNum, 0));
    const discount = toMoney(Math.min(input.discount, subtotal));
    const taxableBase = toMoney(Math.max(0, subtotal - discount));
    const tax = toMoney((taxableBase * input.taxRate) / 100);
    const totalAmount = toMoney(taxableBase + tax);

    if (totalAmount <= 0) {
      return fail("Invoice total amount must be greater than 0.");
    }

    const updated = await prisma.$transaction(async (tx) => {
      const [existing, existingPaymentsCount, client, service, project] = await Promise.all([
        tx.invoice.findUnique({
          where: { id: input.id },
          select: {
            id: true,
            invoiceNumber: true,
            idempotencyKey: true,
            currency: true,
            status: true,
            paidAmount: true,
            serviceId: true,
            paidAt: true,
            installment: { select: { id: true, status: true } },
          },
        }),
        tx.payment.count({ where: { invoiceId: input.id } }),
        tx.client.findUnique({ where: { id: input.clientId }, select: { id: true } }),
        input.serviceId
          ? tx.clientService.findUnique({
              where: { id: input.serviceId },
              select: {
                id: true,
                clientId: true,
                billingType: true,
                billingCycle: true,
                nextBillingDate: true,
              },
            })
          : Promise.resolve(null),
        input.projectId
          ? tx.project.findUnique({
              where: { id: input.projectId },
              select: { id: true, clientId: true },
            })
          : Promise.resolve(null),
      ]);

      if (!existing) throw new Error("Invoice not found.");
      if (existing.status === "PAID") {
        throw new Error("Paid invoices cannot be edited.");
      }
      if (existing.status === "VOID") {
        throw new Error("Void invoices cannot be edited.");
      }
      if (!client) throw new Error("Client not found.");
      if (input.serviceId && (!service || service.clientId !== input.clientId)) {
        throw new Error("Selected service does not belong to this client.");
      }
      if (input.projectId && (!project || (project.clientId && project.clientId !== input.clientId))) {
        throw new Error("Selected project does not belong to this client.");
      }

      const paidAmount = serializeDecimal(existing.paidAmount);
      if (
        existing.currency.toUpperCase() !== input.currency.toUpperCase() &&
        (paidAmount > 0 || existingPaymentsCount > 0)
      ) {
        throw new Error(
          "Cannot change invoice currency when payments already exist on this invoice."
        );
      }
      if (paidAmount > 0 && totalAmount < paidAmount) {
        throw new Error(
          `Invoice total cannot be less than already verified paid amount (${paidAmount}).`
        );
      }

      const nextStatus: InvoiceStatus =
        paidAmount >= totalAmount && totalAmount > 0
          ? "PAID"
          : paidAmount > 0
            ? "PARTIAL"
            : input.status;

      const rollover = await tryMatchRecurringCycleRollover(tx, {
        service,
        existingIdempotencyKey: existing.idempotencyKey,
        dueDate,
        status: nextStatus,
        advanceBillingCycle: input.advanceBillingCycle,
      });

      await tx.invoiceItem.deleteMany({ where: { invoiceId: existing.id } });
      await tx.invoiceItem.createMany({
        data: computedItems.map((ci) => ({
          invoiceId: existing.id,
          description: ci.description,
          quantity: ci.quantity,
          unitPrice: ci.unitPrice,
          lineTotal: ci.lineTotal,
          position: ci.position,
        })),
      });

      const inv = await tx.invoice.update({
        where: { id: existing.id },
        data: {
          ...(rollover ? { idempotencyKey: rollover.idempotencyKey } : {}),
          clientId: input.clientId,
          serviceId: input.serviceId ?? null,
          ...(input.projectId !== undefined ? { projectId: input.projectId ?? null } : {}),
          title: input.title,
          currency: "BDT",
          subtotal: toPrismaDecimal(subtotal),
          discount: toPrismaDecimal(discount),
          taxRate: toPrismaDecimal(input.taxRate),
          tax: toPrismaDecimal(tax),
          totalAmount: toPrismaDecimal(totalAmount),
          issueDate,
          dueDate,
          status: nextStatus,
          paidAt: nextStatus === "PAID" ? (existing.paidAt ?? new Date()) : null,
          notes: input.notes ?? null,
        },
        select: { id: true, invoiceNumber: true, status: true, serviceId: true },
      });

      if (rollover && service) {
        await tx.clientService.update({
          where: { id: service.id },
          data: { nextBillingDate: rollover.nextBillingDate },
        });
      }

      if (
        nextStatus === "PAID" &&
        existing.installment &&
        existing.installment.status !== "PAID"
      ) {
        await tx.projectInstallment.update({
          where: { id: existing.installment.id },
          data: { status: "PAID" },
        });
      }

      const affectedServices = new Set<string>();
      if (existing.serviceId) affectedServices.add(existing.serviceId);
      if (inv.serviceId) affectedServices.add(inv.serviceId);
      const licenseEvals: LicenseEvaluationResult[] = [];
      for (const svcId of affectedServices) {
        const evalRes = await evaluateServiceLicenseState(svcId, tx);
        if (evalRes) licenseEvals.push(evalRes);
      }

      return {
        id: inv.id,
        invoiceNumber: inv.invoiceNumber,
        totalAmount,
        status: inv.status,
        cycleAdvancedTo: rollover ? formatDateOnlyIso(rollover.nextBillingDate) : null,
        licenseEvals,
      };
    });

    for (const evalRes of updated.licenseEvals) {
      await maybeTriggerStatusSyncWebhookForEval(evalRes);
    }

    revalidateBillingSuite([`/finance/invoices/${input.id}/print`]);
    return ok({
      id: updated.id,
      invoiceNumber: updated.invoiceNumber,
      totalAmount: updated.totalAmount,
      status: updated.status,
      cycleAdvancedTo: updated.cycleAdvancedTo,
    });
  } catch (err: unknown) {
    return handleActionError(err, "Failed to update invoice.");
  }
}

export async function listDueInvoicesForStudio(): Promise<DueStudioInvoiceOption[]> {
  await requireModule("finance_invoices");
  const rows = await prisma.invoice.findMany({
    where: {
      status: { in: ["DRAFT", "SENT", "PARTIAL", "OVERDUE"] },
    },
    orderBy: { createdAt: "desc" },
    select: {
      id: true,
      invoiceNumber: true,
      title: true,
      currency: true,
      totalAmount: true,
      paidAmount: true,
      status: true,
      client: { select: { name: true, companyName: true } },
      service: { select: { name: true } },
    },
  });

  return rows
    .map((inv) => {
      const totalAmount = serializeDecimal(inv.totalAmount);
      const paidAmount = serializeDecimal(inv.paidAmount);
      return {
        id: inv.id,
        invoiceNumber: inv.invoiceNumber,
        clientName: inv.client.companyName || inv.client.name,
        title: inv.title,
        serviceName: inv.service?.name ?? null,
        currency: inv.currency,
        totalAmount,
        paidAmount,
        dueAmount: toMoney(Math.max(0, totalAmount - paidAmount)),
        status: inv.status,
      };
    })
    .filter((inv) => inv.dueAmount > 0);
}

export async function listClientPortalInvoices(): Promise<
  ActionResult<SerializedClientPortalInvoice[]>
> {
  try {
    const ctx = await requireClientPortal();

    const invoices = await prisma.invoice.findMany({
      where: {
        clientId: ctx.clientId,
        status: { not: "DRAFT" },
      },
      orderBy: { createdAt: "desc" },
      include: {
        service: { select: { name: true } },
        items: { orderBy: { position: "asc" } },
        payments: { orderBy: { createdAt: "desc" } },
      },
    });

    const data: SerializedClientPortalInvoice[] = invoices.map((inv) => {
      const totalAmount = serializeDecimal(inv.totalAmount);
      const paidAmount = serializeDecimal(inv.paidAmount);
      return {
        id: inv.id,
        invoiceNumber: inv.invoiceNumber,
        title: inv.title,
        serviceName: inv.service?.name ?? null,
        currency: inv.currency,
        subtotal: serializeDecimal(inv.subtotal),
        discount: serializeDecimal(inv.discount),
        taxRate: serializeDecimal(inv.taxRate),
        tax: serializeDecimal(inv.tax),
        totalAmount,
        paidAmount,
        dueAmount: toMoney(Math.max(0, totalAmount - paidAmount)),
        issueDate: formatDateOnlyIso(inv.issueDate),
        dueDate: formatDateOnlyIso(inv.dueDate),
        paidAt: inv.paidAt ? inv.paidAt.toISOString() : null,
        notes: inv.notes,
        status: inv.status,
        items: inv.items.map((item) => {
          const quantity = serializeDecimal(item.quantity);
          const unitPrice = serializeDecimal(item.unitPrice);
          const rawLine = serializeDecimal(item.lineTotal);
          return {
            id: item.id,
            description: item.description,
            quantity,
            unitPrice,
            lineTotal: rawLine > 0 ? rawLine : toMoney(quantity * unitPrice),
          };
        }),
        payments: inv.payments.map((p) => ({
          id: p.id,
          amount: serializeDecimal(p.amount),
          currency: p.currency,
          method: p.method,
          source: p.source,
          verificationStatus: p.verificationStatus,
          trxId: p.trxId,
          proofUrl: p.proofFileId ? `/api/files/${p.proofFileId}` : null,
          paidAt: p.paidAt.toISOString(),
          rejectionReason: p.rejectionReason,
        })),
      };
    });

    return ok(data);
  } catch (err: unknown) {
    return handleActionError(err, "Failed to load portal invoices.");
  }
}
