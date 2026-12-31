import type { InvoiceStatus } from "@prisma/client";
import { prisma } from "../prisma";
import {
  addBillingCycle,
  addDaysToDateOnly,
  formatDateOnlyIso,
  generateNextInvoiceNumber,
  getDhakaTodayIso,
  isPrismaUniqueError,
  parseIsoDateOnly,
  serializeDecimal,
  toPrismaDecimal,
} from "./helpers";
import { evaluateServiceLicenseState } from "./license-engine";

export interface SerializedGeneratedInvoice {
  id: string;
  invoiceNumber: string;
  idempotencyKey: string | null;
  clientId: string;
  serviceId: string | null;
  title: string;
  currency: string;
  subtotal: number;
  discount: number;
  tax: number;
  totalAmount: number;
  paidAmount: number;
  issueDate: string;
  dueDate: string;
  status: InvoiceStatus;
}

export interface InvoiceGenerationResult {
  created: boolean;
  invoice: SerializedGeneratedInvoice;
}

function serializeInvoice(inv: {
  id: string;
  invoiceNumber: string;
  idempotencyKey: string | null;
  clientId: string;
  serviceId: string | null;
  title: string;
  currency: string;
  subtotal: { toString(): string };
  discount: { toString(): string };
  tax: { toString(): string };
  totalAmount: { toString(): string };
  paidAmount: { toString(): string };
  issueDate: Date;
  dueDate: Date;
  status: InvoiceStatus;
}): SerializedGeneratedInvoice {
  return {
    id: inv.id,
    invoiceNumber: inv.invoiceNumber,
    idempotencyKey: inv.idempotencyKey,
    clientId: inv.clientId,
    serviceId: inv.serviceId,
    title: inv.title,
    currency: inv.currency,
    subtotal: serializeDecimal(inv.subtotal.toString()),
    discount: serializeDecimal(inv.discount.toString()),
    tax: serializeDecimal(inv.tax.toString()),
    totalAmount: serializeDecimal(inv.totalAmount.toString()),
    paidAmount: serializeDecimal(inv.paidAmount.toString()),
    issueDate: formatDateOnlyIso(inv.issueDate),
    dueDate: formatDateOnlyIso(inv.dueDate),
    status: inv.status,
  };
}

/**
 * Idempotently generates an invoice for a recurring or one-time ClientService
 * using `idempotencyKey = sub_{serviceId}_{yyyy_mm_dd}` and advances `nextBillingDate`.
 */
export async function createInvoiceFromService(
  serviceId: string,
  billingDate?: Date,
  createdById: string | null = null
): Promise<InvoiceGenerationResult> {
  const service = await prisma.clientService.findUnique({
    where: { id: serviceId },
    select: {
      id: true,
      clientId: true,
      name: true,
      billingType: true,
      billingCycle: true,
      currency: true,
      amount: true,
      nextBillingDate: true,
      status: true,
    },
  });

  if (!service) {
    throw new Error("Client service not found.");
  }

  if (service.status === "CANCELLED") {
    throw new Error("Cannot generate an invoice for a cancelled service.");
  }

  const today = parseIsoDateOnly(getDhakaTodayIso());
  const effectiveBillingDate = parseIsoDateOnly(
    billingDate ?? service.nextBillingDate ?? today
  );
  const dateTag = formatDateOnlyIso(effectiveBillingDate).replace(/-/g, "_");
  const idempotencyKey = `sub_${service.id}_${dateTag}`;

  const existing = await prisma.invoice.findUnique({
    where: { idempotencyKey },
  });
  if (existing) {
    return { created: false, invoice: serializeInvoice(existing) };
  }

  for (let attempt = 0; attempt < 5; attempt += 1) {
    try {
      const createdInvoice = await prisma.$transaction(async (tx) => {
        const existingInTx = await tx.invoice.findUnique({
          where: { idempotencyKey },
        });
        if (existingInTx) {
          return { created: false, invoice: existingInTx };
        }

        const invoiceNumber = await generateNextInvoiceNumber(tx, today);
        const amountDecimal = toPrismaDecimal(serializeDecimal(service.amount));
        const cycleSuffix = service.billingCycle
          ? `${service.billingCycle.replace(/_/g, " ")} · `
          : "";
        const dueDate = effectiveBillingDate;

        const invoice = await tx.invoice.create({
          data: {
            invoiceNumber,
            idempotencyKey,
            clientId: service.clientId,
            serviceId: service.id,
            title: service.name,
            currency: service.currency,
            subtotal: amountDecimal,
            discount: toPrismaDecimal(0),
            taxRate: toPrismaDecimal(0),
            tax: toPrismaDecimal(0),
            totalAmount: amountDecimal,
            paidAmount: toPrismaDecimal(0),
            issueDate: today,
            dueDate,
            status: "SENT",
            createdById,
            items: {
              create: [
                {
                  description: `${service.name} (${cycleSuffix}Cycle ${formatDateOnlyIso(effectiveBillingDate)})`,
                  quantity: toPrismaDecimal(1),
                  unitPrice: amountDecimal,
                  lineTotal: amountDecimal,
                  position: 0,
                },
              ],
            },
          },
        });

        if (service.billingType === "RECURRING" && service.billingCycle) {
          const nextDate = addBillingCycle(effectiveBillingDate, service.billingCycle);
          await tx.clientService.update({
            where: { id: service.id },
            data: { nextBillingDate: nextDate },
          });
        }

        await evaluateServiceLicenseState(service.id, tx);

        return { created: true, invoice };
      });

      return {
        created: createdInvoice.created,
        invoice: serializeInvoice(createdInvoice.invoice),
      };
    } catch (err: unknown) {
      if (isPrismaUniqueError(err)) {
        const raced = await prisma.invoice.findUnique({
          where: { idempotencyKey },
        });
        if (raced) {
          return { created: false, invoice: serializeInvoice(raced) };
        }
        if (attempt < 4) continue;
      }
      throw err;
    }
  }
  throw new Error("Could not allocate a unique invoice number after retries.");
}

/**
 * Idempotently generates an invoice for a ProjectInstallment (DATE or MILESTONE trigger)
 * using `idempotencyKey = inst_{installmentId}` and marks the installment as `INVOICED`.
 */
export async function createInvoiceFromInstallment(
  installmentId: string,
  createdById: string | null = null
): Promise<InvoiceGenerationResult> {
  const idempotencyKey = `inst_${installmentId}`;

  const existingByKey = await prisma.invoice.findUnique({
    where: { idempotencyKey },
  });
  if (existingByKey) {
    return { created: false, invoice: serializeInvoice(existingByKey) };
  }

  for (let attempt = 0; attempt < 5; attempt += 1) {
    try {
      const result = await prisma.$transaction(async (tx) => {
        const installment = await tx.projectInstallment.findUnique({
          where: { id: installmentId },
          include: {
            service: {
              select: {
                id: true,
                clientId: true,
                name: true,
                currency: true,
                status: true,
              },
            },
            invoice: true,
          },
        });

        if (!installment) {
          throw new Error("Project installment not found.");
        }

        if (installment.invoice) {
          return { created: false, invoice: installment.invoice };
        }

        if (installment.status === "CANCELLED") {
          throw new Error("Cannot generate an invoice for a cancelled installment.");
        }

        if (installment.status === "PAID") {
          throw new Error("Installment is already marked as PAID.");
        }

        const existingInTx = await tx.invoice.findUnique({
          where: { idempotencyKey },
        });
        if (existingInTx) {
          if (!installment.invoiceId) {
            await tx.projectInstallment.update({
              where: { id: installment.id },
              data: {
                invoiceId: existingInTx.id,
                status: existingInTx.status === "PAID" ? "PAID" : "INVOICED",
              },
            });
          }
          return { created: false, invoice: existingInTx };
        }

        const today = parseIsoDateOnly(getDhakaTodayIso());
        const invoiceNumber = await generateNextInvoiceNumber(tx, today);
        const amountDecimal = toPrismaDecimal(serializeDecimal(installment.amount));
        const dueDate = installment.dueDate
          ? parseIsoDateOnly(installment.dueDate)
          : addDaysToDateOnly(today, 7);

        const invoice = await tx.invoice.create({
          data: {
            invoiceNumber,
            idempotencyKey,
            clientId: installment.service.clientId,
            serviceId: installment.service.id,
            title: `${installment.service.name} — ${installment.title}`,
            currency: installment.service.currency,
            subtotal: amountDecimal,
            discount: toPrismaDecimal(0),
            taxRate: toPrismaDecimal(0),
            tax: toPrismaDecimal(0),
            totalAmount: amountDecimal,
            paidAmount: toPrismaDecimal(0),
            issueDate: today,
            dueDate,
            status: "SENT",
            createdById,
            items: {
              create: [
                {
                  description: `${installment.service.name} — Installment #${installment.sequenceNo}: ${installment.title}`,
                  quantity: toPrismaDecimal(1),
                  unitPrice: amountDecimal,
                  lineTotal: amountDecimal,
                  position: 0,
                },
              ],
            },
          },
        });

        await tx.projectInstallment.update({
          where: { id: installment.id },
          data: {
            invoiceId: invoice.id,
            status: "INVOICED",
          },
        });

        await evaluateServiceLicenseState(installment.service.id, tx);

        return { created: true, invoice };
      });

      return {
        created: result.created,
        invoice: serializeInvoice(result.invoice),
      };
    } catch (err: unknown) {
      if (isPrismaUniqueError(err)) {
        const raced = await prisma.invoice.findUnique({
          where: { idempotencyKey },
        });
        if (raced) {
          return { created: false, invoice: serializeInvoice(raced) };
        }
        if (attempt < 4) continue;
      }
      throw err;
    }
  }
  throw new Error("Could not allocate a unique invoice number after retries.");
}
