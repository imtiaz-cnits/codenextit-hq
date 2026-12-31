"use server";

import { revalidatePath } from "next/cache";
import type { PaymentMethod, PaymentSource, VerificationStatus } from "@prisma/client";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { AuthError, requireClientPortal, requireStaff } from "@/lib/rbac";
import { serializeDecimal, toMoney, toPrismaDecimal } from "@/lib/billing/helpers";
import {
  assertValidBdtPayment,
  PaymentValidationError,
  runPostSettlementEffects,
  settlePaymentInTx,
  settleVerifiedPayment,
  type PaymentSettlementResult,
} from "@/lib/billing/payment-settlement";
import { sendBillingNotification } from "@/lib/notifications/dispatcher";
import { fail, formatZodError, handleActionError, ok, type ActionResult } from "./_result";

const PAYMENT_METHOD_VALUES = [
  "BKASH",
  "NAGAD",
  "ROCKET",
  "BANK_TRANSFER",
  "CASH",
  "GATEWAY_ONLINE",
  "OTHER",
] as const;

const recordAdminPaymentSchema = z.object({
  invoiceId: z.string().uuid("Invalid invoice ID"),
  amount: z.coerce.number().positive("Payment amount must be greater than 0"),
  currency: z.string().trim().min(3).max(10).optional(),
  method: z.enum(PAYMENT_METHOD_VALUES),
  trxId: z.string().trim().max(128).optional().nullable(),
  senderAccount: z.string().trim().max(100).optional().nullable(),
  paidAt: z.string().trim().optional().nullable(),
  notes: z.string().trim().max(2000).optional().nullable(),
});

const submitClientProofSchema = z.object({
  invoiceId: z.string().uuid("Invalid invoice ID"),
  amount: z.coerce.number().positive("Payment amount must be greater than 0"),
  currency: z.string().trim().min(3).max(10).optional(),
  method: z.enum(PAYMENT_METHOD_VALUES),
  trxId: z.string().trim().min(2, "Transaction ID is required").max(128),
  senderAccount: z.string().trim().max(100).optional().nullable(),
  proofFileId: z.string().uuid("Invalid proof file ID").optional().nullable(),
  notes: z.string().trim().max(2000).optional().nullable(),
});

const rejectPaymentSchema = z.object({
  paymentId: z.string().uuid("Invalid payment ID"),
  reason: z.string().trim().min(3, "Rejection reason is required").max(1000),
});

export interface SerializedPendingPayment {
  id: string;
  invoiceId: string;
  invoiceNumber: string;
  invoiceTotal: number;
  invoicePaid: number;
  clientId: string;
  clientName: string;
  amount: number;
  currency: string;
  method: PaymentMethod;
  source: PaymentSource;
  verificationStatus: VerificationStatus;
  trxId: string | null;
  senderAccount: string | null;
  proofFileId: string | null;
  proofUrl: string | null;
  proofMimeType: string | null;
  proofFileName: string | null;
  notes: string | null;
  paidAt: string;
  createdAt: string;
}

async function requireFinanceOrAdmin() {
  const ctx = await requireStaff();
  if (!ctx.access.isAdmin && !ctx.access.permissions.includes("finance_invoices")) {
    throw new AuthError("Forbidden. Finance or administrator access required.", 403);
  }
  return ctx;
}

export async function recordAdminPayment(
  rawInput: z.input<typeof recordAdminPaymentSchema>
): Promise<ActionResult<PaymentSettlementResult>> {
  try {
    const ctx = await requireFinanceOrAdmin();
    const parsed = recordAdminPaymentSchema.safeParse(rawInput);
    if (!parsed.success) return fail(formatZodError(parsed.error));

    const input = parsed.data;
    if (input.currency && input.currency.trim().toUpperCase() !== "BDT") {
      return fail("Only BDT (৳) payments are supported.");
    }

    const paidAt = input.paidAt ? new Date(input.paidAt) : new Date();
    if (Number.isNaN(paidAt.getTime())) {
      return fail("Invalid payment date.");
    }

    const txOutcome = await prisma.$transaction(async (tx) => {
      const [invoice, verifiedAgg] = await Promise.all([
        tx.invoice.findUnique({
          where: { id: input.invoiceId },
          select: {
            id: true,
            invoiceNumber: true,
            clientId: true,
            currency: true,
            status: true,
            totalAmount: true,
            paidAmount: true,
          },
        }),
        tx.payment.aggregate({
          where: {
            invoiceId: input.invoiceId,
            verificationStatus: "VERIFIED",
          },
          _sum: { amount: true },
        }),
      ]);

      if (!invoice) {
        throw new PaymentValidationError("Invoice not found.");
      }

      const verifiedPaid = serializeDecimal(verifiedAgg._sum.amount);
      assertValidBdtPayment({
        invoiceNumber: invoice.invoiceNumber,
        invoiceStatus: invoice.status,
        invoiceCurrency: invoice.currency,
        invoiceTotal: serializeDecimal(invoice.totalAmount),
        invoicePaid: verifiedPaid,
        paymentAmount: input.amount,
        paymentCurrency: input.currency ?? "BDT",
      });

      const createdPayment = await tx.payment.create({
        data: {
          invoiceId: invoice.id,
          clientId: invoice.clientId,
          amount: toPrismaDecimal(input.amount),
          currency: "BDT",
          method: input.method,
          source: "ADMIN_MANUAL",
          verificationStatus: "PENDING",
          trxId: input.trxId || null,
          senderAccount: input.senderAccount || null,
          paidAt,
          notes: input.notes || null,
        },
        select: { id: true },
      });

      return settlePaymentInTx(tx, createdPayment.id, ctx.userId);
    });

    const settlement = await runPostSettlementEffects(txOutcome);

    revalidatePath("/finance/invoices");
    revalidatePath("/finance/transactions");
    revalidatePath("/billing/services");
    revalidatePath("/billing/licenses");
    revalidatePath("/portal/invoices");
    revalidatePath("/dashboard");
    return ok(settlement);
  } catch (err: unknown) {
    if (err instanceof PaymentValidationError) {
      return fail(err.message);
    }
    return handleActionError(err, "Failed to record payment.");
  }
}

export async function submitClientPaymentProof(
  rawInput: z.input<typeof submitClientProofSchema>
): Promise<ActionResult<{ paymentId: string; invoiceNumber: string; verificationStatus: VerificationStatus }>> {
  try {
    const ctx = await requireClientPortal();
    const parsed = submitClientProofSchema.safeParse(rawInput);
    if (!parsed.success) return fail(formatZodError(parsed.error));

    const input = parsed.data;
    if (input.currency && input.currency.trim().toUpperCase() !== "BDT") {
      return fail("Only BDT (৳) payments are supported.");
    }

    const [invoice, verifiedAgg, proofFile] = await Promise.all([
      prisma.invoice.findUnique({
        where: { id: input.invoiceId },
        select: {
          id: true,
          invoiceNumber: true,
          clientId: true,
          currency: true,
          status: true,
          totalAmount: true,
          paidAmount: true,
          client: { select: { name: true, companyName: true } },
        },
      }),
      prisma.payment.aggregate({
        where: {
          invoiceId: input.invoiceId,
          verificationStatus: "VERIFIED",
        },
        _sum: { amount: true },
      }),
      input.proofFileId
        ? prisma.storedFile.findUnique({
            where: { id: input.proofFileId },
            select: { id: true, scope: true, uploadedById: true },
          })
        : Promise.resolve(null),
    ]);

    if (!invoice || invoice.clientId !== ctx.clientId) {
      return fail("Invoice not found.");
    }

    if (invoice.status === "DRAFT") {
      return fail(`Invoice ${invoice.invoiceNumber} is not eligible for payment submission.`);
    }

    const currentPaid = Math.max(
      serializeDecimal(invoice.paidAmount),
      serializeDecimal(verifiedAgg._sum.amount)
    );
    try {
      assertValidBdtPayment({
        invoiceNumber: invoice.invoiceNumber,
        invoiceStatus: invoice.status,
        invoiceCurrency: invoice.currency,
        invoiceTotal: serializeDecimal(invoice.totalAmount),
        invoicePaid: currentPaid,
        paymentAmount: input.amount,
        paymentCurrency: input.currency ?? "BDT",
      });
    } catch (validationErr: unknown) {
      if (validationErr instanceof PaymentValidationError) {
        return fail(validationErr.message);
      }
      throw validationErr;
    }

    if (input.proofFileId) {
      if (!proofFile || proofFile.scope !== "PAYMENT_PROOF") {
        return fail("Uploaded proof file must have scope PAYMENT_PROOF.");
      }
      if (proofFile.uploadedById !== ctx.userId) {
        return fail("Forbidden. You cannot attach another user's payment proof file.");
      }
    }

    const payment = await prisma.$transaction(async (tx) => {
      const created = await tx.payment.create({
        data: {
          invoiceId: invoice.id,
          clientId: ctx.clientId,
          amount: toPrismaDecimal(input.amount),
          currency: "BDT",
          method: input.method,
          source: "CLIENT_PROOF",
          verificationStatus: "PENDING",
          trxId: input.trxId,
          senderAccount: input.senderAccount || null,
          proofFileId: proofFile?.id ?? null,
          paidAt: new Date(),
          notes: input.notes || null,
        },
        select: { id: true, verificationStatus: true },
      });

      if (proofFile) {
        await tx.storedFile.update({
          where: { id: proofFile.id },
          data: { entityId: created.id },
        });
      }

      return created;
    });

    const clientDisplay = invoice.client.companyName || invoice.client.name;
    await sendBillingNotification({
      idempotencyKey: `payment_proof_submitted_${payment.id}`,
      channel: "IN_APP",
      recipient: "ADMINS",
      subject: `Payment Proof Submitted (${invoice.invoiceNumber})`,
      message: `${clientDisplay} submitted ${toMoney(input.amount)} BDT via ${input.method.replace(/_/g, " ")} (TrxID: ${input.trxId}). Awaiting verification.`,
      entityType: "PAYMENT",
      entityId: payment.id,
      link: "/finance/invoices",
      inAppType: "info",
    });

    revalidatePath("/portal/invoices");
    revalidatePath("/finance/invoices");
    revalidatePath("/dashboard");

    return ok({
      paymentId: payment.id,
      invoiceNumber: invoice.invoiceNumber,
      verificationStatus: payment.verificationStatus,
    });
  } catch (err: unknown) {
    return handleActionError(err, "Failed to submit payment proof.");
  }
}

export async function approveClientPayment(
  paymentId: string
): Promise<ActionResult<PaymentSettlementResult>> {
  try {
    const ctx = await requireFinanceOrAdmin();
    const idCheck = z.string().uuid("Invalid payment ID").safeParse(paymentId);
    if (!idCheck.success) return fail(formatZodError(idCheck.error));

    const settlement = await settleVerifiedPayment(idCheck.data, ctx.userId);

    revalidatePath("/finance/invoices");
    revalidatePath("/finance/transactions");
    revalidatePath("/billing/services");
    revalidatePath("/billing/licenses");
    revalidatePath("/portal/invoices");
    revalidatePath("/dashboard");
    return ok(settlement);
  } catch (err: unknown) {
    if (err instanceof PaymentValidationError) {
      return fail(err.message);
    }
    return handleActionError(err, "Failed to approve payment.");
  }
}

export async function rejectClientPayment(
  paymentId: string,
  reason: string
): Promise<ActionResult<{ paymentId: string; verificationStatus: VerificationStatus }>> {
  try {
    const ctx = await requireFinanceOrAdmin();
    const parsed = rejectPaymentSchema.safeParse({ paymentId, reason });
    if (!parsed.success) return fail(formatZodError(parsed.error));

    const claimed = await prisma.payment.updateMany({
      where: {
        id: parsed.data.paymentId,
        verificationStatus: "PENDING",
      },
      data: {
        verificationStatus: "REJECTED",
        rejectionReason: parsed.data.reason,
        verifiedById: ctx.userId,
        verifiedAt: new Date(),
      },
    });

    if (claimed.count === 0) {
      const existing = await prisma.payment.findUnique({
        where: { id: parsed.data.paymentId },
        select: { verificationStatus: true },
      });
      if (!existing) return fail("Payment not found.");
      if (existing.verificationStatus === "VERIFIED") {
        return fail("Cannot reject a payment that has already been verified and settled.");
      }
      return fail("Payment has already been rejected.");
    }

    revalidatePath("/finance/invoices");
    revalidatePath("/portal/invoices");
    revalidatePath("/dashboard");
    return ok({
      paymentId: parsed.data.paymentId,
      verificationStatus: "REJECTED",
    });
  } catch (err: unknown) {
    return handleActionError(err, "Failed to reject payment.");
  }
}

export async function listPendingPayments(): Promise<ActionResult<SerializedPendingPayment[]>> {
  try {
    await requireFinanceOrAdmin();

    const payments = await prisma.payment.findMany({
      where: { verificationStatus: "PENDING" },
      orderBy: { createdAt: "desc" },
      include: {
        client: { select: { name: true, companyName: true } },
        invoice: {
          select: {
            invoiceNumber: true,
            totalAmount: true,
            paidAmount: true,
          },
        },
        proofFile: {
          select: {
            mimeType: true,
            originalName: true,
          },
        },
      },
    });

    const data: SerializedPendingPayment[] = payments.map((p) => ({
      id: p.id,
      invoiceId: p.invoiceId,
      invoiceNumber: p.invoice.invoiceNumber,
      invoiceTotal: serializeDecimal(p.invoice.totalAmount),
      invoicePaid: serializeDecimal(p.invoice.paidAmount),
      clientId: p.clientId,
      clientName: p.client.companyName || p.client.name,
      amount: serializeDecimal(p.amount),
      currency: p.currency,
      method: p.method,
      source: p.source,
      verificationStatus: p.verificationStatus,
      trxId: p.trxId,
      senderAccount: p.senderAccount,
      proofFileId: p.proofFileId,
      proofUrl: p.proofFileId ? `/api/files/${p.proofFileId}` : null,
      proofMimeType: p.proofFile?.mimeType ?? null,
      proofFileName: p.proofFile?.originalName ?? null,
      notes: p.notes,
      paidAt: p.paidAt.toISOString(),
      createdAt: p.createdAt.toISOString(),
    }));

    return ok(data);
  } catch (err: unknown) {
    return handleActionError(err, "Failed to list pending payments.");
  }
}
