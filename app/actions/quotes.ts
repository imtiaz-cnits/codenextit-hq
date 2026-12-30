"use server";

import { revalidatePath } from "next/cache";
import type { QuoteStatus } from "@prisma/client";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requireModule } from "@/lib/rbac";
import {
  addDaysToDateOnly,
  formatDateOnlyIso,
  generateNextInvoiceNumber,
  getDhakaTodayIso,
  isPrismaUniqueError,
  parseIsoDateOnly,
  serializeDecimal,
  toMoney,
  toPrismaDecimal,
  type DbClient,
} from "@/lib/billing/helpers";
import { fail, formatZodError, handleActionError, ok, type ActionResult } from "./_result";

const QUOTE_STATUS_VALUES = ["DRAFT", "SENT", "ACCEPTED", "REJECTED", "EXPIRED"] as const;

const quoteItemInputSchema = z.object({
  description: z.string().trim().min(1, "Item description is required").max(255),
  quantity: z.coerce.number().positive("Quantity must be greater than 0"),
  unitPrice: z.coerce.number().min(0, "Unit price cannot be negative"),
});

const createQuoteSchema = z.object({
  clientId: z.string().uuid("Invalid client ID").optional().nullable(),
  projectId: z.string().uuid("Invalid project ID").optional().nullable(),
  title: z.string().trim().min(1, "Quotation title is required").max(191),
  currency: z
    .string()
    .trim()
    .transform((v) => v.toUpperCase())
    .refine((v) => v === "BDT", "Only BDT (৳) currency is supported.")
    .default("BDT"),
  taxRate: z.coerce.number().min(0).max(100).default(0),
  status: z.enum(QUOTE_STATUS_VALUES).default("DRAFT"),
  issuedAt: z.string().trim().min(8, "Issue date is required"),
  validUntil: z
    .string()
    .trim()
    .optional()
    .nullable()
    .transform((v) => (v && v.length >= 8 ? v : null)),
  notes: z
    .string()
    .trim()
    .max(5000)
    .optional()
    .nullable()
    .transform((v) => (v && v.length > 0 ? v : null)),
  items: z.array(quoteItemInputSchema).min(1, "At least one line item is required"),
});

const updateQuoteSchema = createQuoteSchema.extend({
  id: z.string().uuid("Invalid quote ID"),
});

export interface SerializedQuoteItem {
  id: string;
  description: string;
  quantity: number;
  unitPrice: number;
  lineTotal: number;
  position: number;
}

export interface SerializedQuote {
  id: string;
  number: string;
  clientId: string | null;
  clientName: string | null;
  clientContact: string | null;
  clientEmail: string | null;
  clientPhone: string | null;
  clientAddress: string | null;
  clientVatBin: string | null;
  projectId: string | null;
  projectName: string | null;
  title: string;
  currency: string;
  subtotal: number;
  taxRate: number;
  taxAmount: number;
  totalAmount: number;
  status: QuoteStatus;
  issuedAt: string;
  validUntil: string | null;
  notes: string | null;
  convertedInvoiceId: string | null;
  convertedInvoiceNumber: string | null;
  items: SerializedQuoteItem[];
  createdAt: string;
}

async function generateNextQuoteNumber(
  tx: DbClient,
  issueDate: Date = new Date()
): Promise<string> {
  const year = getDhakaTodayIso(issueDate).slice(0, 4);
  const prefix = `QT-${year}-`;

  const rows = await tx.quote.findMany({
    where: { number: { startsWith: prefix } },
    select: { number: true },
  });

  let maxSeq = 0;
  for (const row of rows) {
    const parsed = Number.parseInt(row.number.slice(prefix.length), 10);
    if (Number.isFinite(parsed) && parsed > maxSeq) {
      maxSeq = parsed;
    }
  }

  return `${prefix}${String(maxSeq + 1).padStart(4, "0")}`;
}

export async function listQuotes(): Promise<ActionResult<SerializedQuote[]>> {
  try {
    await requireModule("finance_quotes");

    const rows = await prisma.quote.findMany({
      orderBy: [{ createdAt: "desc" }],
      select: {
        id: true,
        number: true,
        clientId: true,
        projectId: true,
        title: true,
        currency: true,
        subtotal: true,
        taxRate: true,
        taxAmount: true,
        totalAmount: true,
        status: true,
        issuedAt: true,
        validUntil: true,
        notes: true,
        createdAt: true,
        client: {
          select: {
            companyName: true,
            contactPerson: true,
            email: true,
            phone: true,
            address: true,
            vatBin: true,
          },
        },
        project: { select: { name: true } },
        items: {
          orderBy: { position: "asc" },
          select: {
            id: true,
            description: true,
            quantity: true,
            unitPrice: true,
            lineTotal: true,
            position: true,
          },
        },
        invoices: {
          take: 1,
          orderBy: { createdAt: "desc" },
          select: { id: true, invoiceNumber: true },
        },
      },
    });

    const data: SerializedQuote[] = rows.map((q) => ({
      id: q.id,
      number: q.number,
      clientId: q.clientId,
      clientName: q.client?.companyName ?? null,
      clientContact: q.client?.contactPerson ?? null,
      clientEmail: q.client?.email ?? null,
      clientPhone: q.client?.phone ?? null,
      clientAddress: q.client?.address ?? null,
      clientVatBin: q.client?.vatBin ?? null,
      projectId: q.projectId,
      projectName: q.project?.name ?? null,
      title: q.title,
      currency: q.currency,
      subtotal: serializeDecimal(q.subtotal),
      taxRate: serializeDecimal(q.taxRate),
      taxAmount: serializeDecimal(q.taxAmount),
      totalAmount: serializeDecimal(q.totalAmount),
      status: q.status,
      issuedAt: formatDateOnlyIso(q.issuedAt),
      validUntil: q.validUntil ? formatDateOnlyIso(q.validUntil) : null,
      notes: q.notes,
      convertedInvoiceId: q.invoices[0]?.id ?? null,
      convertedInvoiceNumber: q.invoices[0]?.invoiceNumber ?? null,
      items: q.items.map((it) => ({
        id: it.id,
        description: it.description,
        quantity: serializeDecimal(it.quantity),
        unitPrice: serializeDecimal(it.unitPrice),
        lineTotal: serializeDecimal(it.lineTotal),
        position: it.position,
      })),
      createdAt: q.createdAt.toISOString(),
    }));

    return ok(data);
  } catch (err: unknown) {
    return handleActionError(err, "Failed to load quotations");
  }
}

export async function createQuote(
  input: z.input<typeof createQuoteSchema>
): Promise<ActionResult<{ id: string; number: string }>> {
  try {
    const ctx = await requireModule("finance_quotes");
    const parsed = createQuoteSchema.safeParse(input);
    if (!parsed.success) return fail(formatZodError(parsed.error));

    const d = parsed.data;
    const issueDate = parseIsoDateOnly(d.issuedAt);
    const validUntil = d.validUntil ? parseIsoDateOnly(d.validUntil) : null;

    const preparedItems = d.items.map((item, idx) => {
      const lineTotal = toMoney(item.quantity * item.unitPrice);
      return {
        description: item.description,
        quantity: toPrismaDecimal(item.quantity),
        unitPrice: toPrismaDecimal(item.unitPrice),
        lineTotal: toPrismaDecimal(lineTotal),
        position: idx,
        lineTotalNum: lineTotal,
      };
    });

    const subtotal = toMoney(preparedItems.reduce((s, it) => s + it.lineTotalNum, 0));
    const taxAmount = toMoney((subtotal * d.taxRate) / 100);
    const totalAmount = toMoney(subtotal + taxAmount);

    let created: { id: string; number: string } | null = null;
    for (let attempt = 0; attempt < 5; attempt += 1) {
      try {
        created = await prisma.$transaction(async (tx) => {
          const number = await generateNextQuoteNumber(tx, issueDate);
          return tx.quote.create({
            data: {
              number,
              clientId: d.clientId ?? null,
              projectId: d.projectId ?? null,
              title: d.title,
              currency: "BDT",
              subtotal: toPrismaDecimal(subtotal),
              taxRate: toPrismaDecimal(d.taxRate),
              taxAmount: toPrismaDecimal(taxAmount),
              totalAmount: toPrismaDecimal(totalAmount),
              status: d.status,
              issuedAt: issueDate,
              validUntil,
              notes: d.notes,
              createdById: ctx.userId,
              items: {
                create: preparedItems.map((it) => ({
                  description: it.description,
                  quantity: it.quantity,
                  unitPrice: it.unitPrice,
                  lineTotal: it.lineTotal,
                  position: it.position,
                })),
              },
            },
            select: { id: true, number: true },
          });
        });
        break;
      } catch (err: unknown) {
        if (isPrismaUniqueError(err) && attempt < 4) continue;
        throw err;
      }
    }
    if (!created) return fail("Failed to allocate unique quotation number.");

    revalidatePath("/finance/quotes");
    return ok(created);
  } catch (err: unknown) {
    return handleActionError(err, "Failed to create quotation");
  }
}

export async function updateQuote(
  input: z.input<typeof updateQuoteSchema>
): Promise<ActionResult<{ id: string }>> {
  try {
    await requireModule("finance_quotes");
    const parsed = updateQuoteSchema.safeParse(input);
    if (!parsed.success) return fail(formatZodError(parsed.error));

    const d = parsed.data;
    const issueDate = parseIsoDateOnly(d.issuedAt);
    const validUntil = d.validUntil ? parseIsoDateOnly(d.validUntil) : null;

    const preparedItems = d.items.map((item, idx) => {
      const lineTotal = toMoney(item.quantity * item.unitPrice);
      return {
        description: item.description,
        quantity: toPrismaDecimal(item.quantity),
        unitPrice: toPrismaDecimal(item.unitPrice),
        lineTotal: toPrismaDecimal(lineTotal),
        position: idx,
        lineTotalNum: lineTotal,
      };
    });

    const subtotal = toMoney(preparedItems.reduce((s, it) => s + it.lineTotalNum, 0));
    const taxAmount = toMoney((subtotal * d.taxRate) / 100);
    const totalAmount = toMoney(subtotal + taxAmount);

    await prisma.$transaction(async (tx) => {
      await tx.quote.update({
        where: { id: d.id },
        data: {
          clientId: d.clientId ?? null,
          projectId: d.projectId ?? null,
          title: d.title,
          currency: "BDT",
          subtotal: toPrismaDecimal(subtotal),
          taxRate: toPrismaDecimal(d.taxRate),
          taxAmount: toPrismaDecimal(taxAmount),
          totalAmount: toPrismaDecimal(totalAmount),
          status: d.status,
          issuedAt: issueDate,
          validUntil,
          notes: d.notes,
        },
      });

      await tx.quoteItem.deleteMany({ where: { quoteId: d.id } });
      await tx.quoteItem.createMany({
        data: preparedItems.map((it) => ({
          quoteId: d.id,
          description: it.description,
          quantity: it.quantity,
          unitPrice: it.unitPrice,
          lineTotal: it.lineTotal,
          position: it.position,
        })),
      });
    });

    revalidatePath("/finance/quotes");
    return ok({ id: d.id });
  } catch (err: unknown) {
    return handleActionError(err, "Failed to update quotation");
  }
}

export async function updateQuoteStatus(
  id: string,
  status: QuoteStatus
): Promise<ActionResult<{ id: string; status: QuoteStatus }>> {
  try {
    await requireModule("finance_quotes");
    const parsed = z
      .object({
        id: z.string().uuid(),
        status: z.enum(QUOTE_STATUS_VALUES),
      })
      .safeParse({ id, status });
    if (!parsed.success) return fail(formatZodError(parsed.error));

    await prisma.quote.update({
      where: { id: parsed.data.id },
      data: { status: parsed.data.status },
    });

    revalidatePath("/finance/quotes");
    return ok(parsed.data);
  } catch (err: unknown) {
    return handleActionError(err, "Failed to update quotation status");
  }
}

export async function deleteQuote(id: string): Promise<ActionResult<{ deleted: true }>> {
  try {
    await requireModule("finance_quotes");
    if (!z.string().uuid().safeParse(id).success) return fail("Invalid quote ID.");

    await prisma.quote.delete({ where: { id } });
    revalidatePath("/finance/quotes");
    return ok({ deleted: true });
  } catch (err: unknown) {
    return handleActionError(err, "Failed to delete quotation");
  }
}

export async function convertQuoteToInvoice(
  quoteId: string
): Promise<ActionResult<{ invoiceId: string; invoiceNumber: string }>> {
  try {
    const ctx = await requireModule("finance_quotes");
    if (!z.string().uuid().safeParse(quoteId).success) {
      return fail("Invalid quotation ID.");
    }

    let result: { id: string; invoiceNumber: string } | null = null;
    for (let attempt = 0; attempt < 5; attempt += 1) {
      try {
        result = await prisma.$transaction(async (tx) => {
          const [quote, existingInvoice] = await Promise.all([
            tx.quote.findUnique({
              where: { id: quoteId },
              include: { items: { orderBy: { position: "asc" } } },
            }),
            tx.invoice.findFirst({
              where: { quoteId },
              select: { id: true, invoiceNumber: true },
            }),
          ]);

          if (!quote) {
            throw new Error("Quotation not found.");
          }
          if (existingInvoice) {
            throw new Error(
              `Quotation was already converted to invoice ${existingInvoice.invoiceNumber}.`
            );
          }
          if (!quote.clientId) {
            throw new Error("Please assign a client to this quotation before converting to an invoice.");
          }
          if (quote.currency.toUpperCase() !== "BDT") {
            throw new Error("Only BDT (৳) quotations can be converted to invoices.");
          }

          const today = parseIsoDateOnly(getDhakaTodayIso());
          const dueDate = addDaysToDateOnly(today, 15);
          const invoiceNumber = await generateNextInvoiceNumber(tx, today);

          const itemsToCreate =
            quote.items.length > 0
              ? quote.items.map((it, idx) => ({
                  description: it.description,
                  quantity: it.quantity,
                  unitPrice: it.unitPrice,
                  lineTotal: it.lineTotal,
                  position: idx,
                }))
              : [
                  {
                    description: quote.title,
                    quantity: toPrismaDecimal(1),
                    unitPrice: quote.totalAmount,
                    lineTotal: quote.totalAmount,
                    position: 0,
                  },
                ];

          const invoice = await tx.invoice.create({
            data: {
              invoiceNumber,
              idempotencyKey: `quote_conv_${quote.id}`,
              clientId: quote.clientId,
              projectId: quote.projectId,
              quoteId: quote.id,
              title: quote.title,
              currency: quote.currency,
              subtotal: quote.subtotal,
              discount: toPrismaDecimal(0),
              taxRate: quote.taxRate,
              tax: quote.taxAmount,
              totalAmount: quote.totalAmount,
              paidAmount: toPrismaDecimal(0),
              issueDate: today,
              dueDate,
              status: "SENT",
              notes: quote.notes,
              createdById: ctx.userId,
              items: { create: itemsToCreate },
            },
            select: { id: true, invoiceNumber: true },
          });

          await tx.quote.update({
            where: { id: quote.id },
            data: { status: "ACCEPTED" },
          });

          return invoice;
        });
        break;
      } catch (err: unknown) {
        if (isPrismaUniqueError(err) && attempt < 4) continue;
        throw err;
      }
    }
    if (!result) return fail("Failed to allocate unique invoice number.");

    revalidatePath("/finance/quotes");
    revalidatePath("/finance/invoices");
    revalidatePath("/dashboard");
    return ok({ invoiceId: result.id, invoiceNumber: result.invoiceNumber });
  } catch (err: unknown) {
    return handleActionError(err, "Failed to convert quotation to invoice");
  }
}

export async function getQuoteById(
  quoteId: string
): Promise<ActionResult<SerializedQuote>> {
  try {
    await requireModule("finance_quotes");
    if (!z.string().uuid().safeParse(quoteId).success) {
      return fail("Invalid quotation ID");
    }

    const q = await prisma.quote.findUnique({
      where: { id: quoteId },
      select: {
        id: true,
        number: true,
        clientId: true,
        projectId: true,
        title: true,
        currency: true,
        subtotal: true,
        taxRate: true,
        taxAmount: true,
        totalAmount: true,
        status: true,
        issuedAt: true,
        validUntil: true,
        notes: true,
        createdAt: true,
        client: {
          select: {
            companyName: true,
            contactPerson: true,
            email: true,
            phone: true,
            address: true,
            vatBin: true,
          },
        },
        project: { select: { name: true } },
        items: {
          orderBy: { position: "asc" },
          select: {
            id: true,
            description: true,
            quantity: true,
            unitPrice: true,
            lineTotal: true,
            position: true,
          },
        },
        invoices: {
          take: 1,
          orderBy: { createdAt: "desc" },
          select: { id: true, invoiceNumber: true },
        },
      },
    });

    if (!q) return fail("Quotation not found");

    return ok({
      id: q.id,
      number: q.number,
      clientId: q.clientId,
      clientName: q.client?.companyName ?? null,
      clientContact: q.client?.contactPerson ?? null,
      clientEmail: q.client?.email ?? null,
      clientPhone: q.client?.phone ?? null,
      clientAddress: q.client?.address ?? null,
      clientVatBin: q.client?.vatBin ?? null,
      projectId: q.projectId,
      projectName: q.project?.name ?? null,
      title: q.title,
      currency: q.currency,
      subtotal: serializeDecimal(q.subtotal),
      taxRate: serializeDecimal(q.taxRate),
      taxAmount: serializeDecimal(q.taxAmount),
      totalAmount: serializeDecimal(q.totalAmount),
      status: q.status,
      issuedAt: formatDateOnlyIso(q.issuedAt),
      validUntil: q.validUntil ? formatDateOnlyIso(q.validUntil) : null,
      notes: q.notes,
      convertedInvoiceId: q.invoices[0]?.id ?? null,
      convertedInvoiceNumber: q.invoices[0]?.invoiceNumber ?? null,
      items: q.items.map((it) => ({
        id: it.id,
        description: it.description,
        quantity: serializeDecimal(it.quantity),
        unitPrice: serializeDecimal(it.unitPrice),
        lineTotal: serializeDecimal(it.lineTotal),
        position: it.position,
      })),
      createdAt: q.createdAt.toISOString(),
    });
  } catch (err: unknown) {
    return handleActionError(err, "Failed to load quotation");
  }
}
