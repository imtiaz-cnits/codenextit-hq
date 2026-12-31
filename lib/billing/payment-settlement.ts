import type { InvoiceStatus, LicenseStatus, VerificationStatus } from "@prisma/client";
import { prisma } from "../prisma";
import {
  getDhakaTodayIso,
  isPrismaUniqueError,
  parseIsoDateOnly,
  serializeDecimal,
  toMoney,
  toPrismaDecimal,
  type DbClient,
} from "./helpers";
import {
  evaluateServiceLicenseState,
  triggerLicenseUnlockWebhook,
  type LicenseEvaluationResult,
  type UnlockWebhookResult,
} from "./license-engine";

export class PaymentValidationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "PaymentValidationError";
  }
}

export interface PaymentSettlementResult {
  alreadySettled: boolean;
  paymentId: string;
  verificationStatus: VerificationStatus;
  invoiceId: string;
  invoiceNumber: string;
  invoiceStatus: InvoiceStatus;
  paidAmount: number;
  totalAmount: number;
  installmentMarkedPaid: boolean;
  transactionId: string | null;
  licenseStatus: LicenseStatus | null;
  licenseUnlocked: boolean;
  unlockWebhookResult: UnlockWebhookResult | null;
}

interface InternalSettlementOutcome {
  alreadySettled: boolean;
  paymentId: string;
  verificationStatus: VerificationStatus;
  invoiceId: string;
  invoiceNumber: string;
  invoiceStatus: InvoiceStatus;
  paidAmount: number;
  totalAmount: number;
  installmentMarkedPaid: boolean;
  transactionId: string | null;
  licenseEval: LicenseEvaluationResult | null;
}

export const OVERPAYMENT_TOLERANCE = 0.01;

export function assertValidBdtPayment(params: {
  invoiceNumber: string;
  invoiceStatus: InvoiceStatus;
  invoiceCurrency: string;
  invoiceTotal: number;
  invoicePaid: number;
  paymentAmount: number;
  paymentCurrency?: string;
}): void {
  const invCurr = params.invoiceCurrency.trim().toUpperCase();
  const payCurr = (params.paymentCurrency ?? invCurr).trim().toUpperCase();

  if (invCurr !== "BDT" || payCurr !== "BDT") {
    throw new PaymentValidationError(
      `Only BDT (৳) currency is supported for invoice billing (got invoice=${invCurr}, payment=${payCurr}).`
    );
  }
  if (payCurr !== invCurr) {
    throw new PaymentValidationError(
      `Currency mismatch: payment is ${payCurr} but invoice ${params.invoiceNumber} is ${invCurr}.`
    );
  }
  if (params.invoiceStatus === "VOID") {
    throw new PaymentValidationError(
      `Cannot settle payment against VOID invoice ${params.invoiceNumber}.`
    );
  }
  if (params.invoiceStatus === "PAID") {
    throw new PaymentValidationError(
      `Invoice ${params.invoiceNumber} is already PAID.`
    );
  }
  if (params.paymentAmount <= 0 || !Number.isFinite(params.paymentAmount)) {
    throw new PaymentValidationError("Payment amount must be greater than 0.");
  }
  const remaining = toMoney(Math.max(0, params.invoiceTotal - params.invoicePaid));
  if (params.invoicePaid + params.paymentAmount > params.invoiceTotal + OVERPAYMENT_TOLERANCE) {
    throw new PaymentValidationError(
      `Payment amount (${toMoney(params.paymentAmount)} BDT) exceeds remaining invoice balance (${remaining} BDT) on ${params.invoiceNumber}.`
    );
  }
}

async function finalizePostCommitUnlock(
  txOutcome: InternalSettlementOutcome
): Promise<PaymentSettlementResult> {
  let unlockWebhookResult: UnlockWebhookResult | null = null;
  const licenseEval = txOutcome.licenseEval;
  const transitionedToUnlocked = Boolean(
    !txOutcome.alreadySettled &&
      licenseEval &&
      licenseEval.instanceId &&
      (licenseEval.previousStatus === "SUSPENDED" || licenseEval.previousStatus === "GRACE") &&
      (licenseEval.status === "ACTIVE" || licenseEval.status === "WARNING")
  );

  if (transitionedToUnlocked && licenseEval && licenseEval.instanceId) {
    unlockWebhookResult = await triggerLicenseUnlockWebhook({
      id: licenseEval.instanceId,
      serviceId: licenseEval.serviceId,
      appName: licenseEval.appName ?? licenseEval.serviceName,
      status: licenseEval.status,
      webhookUnlockUrl: licenseEval.webhookUnlockUrl,
      webhookSecretHash: licenseEval.webhookSecretHash,
    });
  }

  return {
    alreadySettled: txOutcome.alreadySettled,
    paymentId: txOutcome.paymentId,
    verificationStatus: txOutcome.verificationStatus,
    invoiceId: txOutcome.invoiceId,
    invoiceNumber: txOutcome.invoiceNumber,
    invoiceStatus: txOutcome.invoiceStatus,
    paidAmount: txOutcome.paidAmount,
    totalAmount: txOutcome.totalAmount,
    installmentMarkedPaid: txOutcome.installmentMarkedPaid,
    transactionId: txOutcome.transactionId,
    licenseStatus: licenseEval?.status ?? null,
    licenseUnlocked: transitionedToUnlocked,
    unlockWebhookResult,
  };
}

/**
 * Settles a payment inside an existing Prisma transaction with strict atomic claim
 * (`WHERE id = paymentId AND verificationStatus = 'PENDING'`), BDT currency-match,
 * PAID/VOID/overpayment guards, and unique double-entry INCOME posting.
 */
export async function settlePaymentInTx(
  tx: DbClient,
  paymentId: string,
  verifierUserId: string | null
): Promise<InternalSettlementOutcome> {
  const payment = await tx.payment.findUnique({
    where: { id: paymentId },
    include: {
      invoice: {
        include: {
          installment: {
            select: { id: true, status: true },
          },
          service: {
            select: {
              id: true,
              name: true,
              serviceType: true,
            },
          },
        },
      },
    },
  });

  if (!payment) {
    throw new PaymentValidationError("Payment record not found.");
  }

  if (payment.verificationStatus === "REJECTED") {
    throw new PaymentValidationError("Cannot verify a payment that has already been rejected.");
  }

  const totalAmount = serializeDecimal(payment.invoice.totalAmount);
  const paymentAmount = serializeDecimal(payment.amount);
  const wasAlreadyVerified = payment.verificationStatus === "VERIFIED";
  let alreadySettled = wasAlreadyVerified;

  const now = new Date();

  if (!wasAlreadyVerified) {
    const preVerifiedAgg = await tx.payment.aggregate({
      where: {
        invoiceId: payment.invoiceId,
        verificationStatus: "VERIFIED",
      },
      _sum: { amount: true },
    });
    const currentPaid = serializeDecimal(preVerifiedAgg._sum.amount);

    assertValidBdtPayment({
      invoiceNumber: payment.invoice.invoiceNumber,
      invoiceStatus: payment.invoice.status,
      invoiceCurrency: payment.invoice.currency,
      invoiceTotal: totalAmount,
      invoicePaid: currentPaid,
      paymentAmount,
      paymentCurrency: payment.currency,
    });

    // Atomic compare-and-swap claim prevents concurrent double-settlement races
    const claimed = await tx.payment.updateMany({
      where: {
        id: payment.id,
        verificationStatus: "PENDING",
      },
      data: {
        verificationStatus: "VERIFIED",
        verifiedById: verifierUserId,
        verifiedAt: now,
        rejectionReason: null,
      },
    });

    if (claimed.count === 0) {
      const fresh = await tx.payment.findUnique({
        where: { id: payment.id },
        select: { verificationStatus: true },
      });
      if (fresh?.verificationStatus === "VERIFIED") {
        alreadySettled = true;
      } else {
        throw new PaymentValidationError("Payment is no longer pending verification.");
      }
    }
  }

  // Recompute authoritative paid total from all VERIFIED payments on this invoice
  const verifiedAgg = await tx.payment.aggregate({
    where: {
      invoiceId: payment.invoiceId,
      verificationStatus: "VERIFIED",
    },
    _sum: { amount: true },
  });

  const paidAmount = serializeDecimal(verifiedAgg._sum.amount);
  const isFullyPaid = paidAmount >= totalAmount && totalAmount > 0;
  const nextInvoiceStatus: InvoiceStatus = isFullyPaid ? "PAID" : "PARTIAL";

  await tx.invoice.update({
    where: { id: payment.invoiceId },
    data: {
      paidAmount: toPrismaDecimal(paidAmount),
      status: nextInvoiceStatus,
      paidAt: isFullyPaid ? (payment.invoice.paidAt ?? now) : null,
    },
  });

  let installmentMarkedPaid = false;
  if (
    isFullyPaid &&
    payment.invoice.installment &&
    payment.invoice.installment.status !== "PAID"
  ) {
    await tx.projectInstallment.update({
      where: { id: payment.invoice.installment.id },
      data: { status: "PAID" },
    });
    installmentMarkedPaid = true;
  }

  // Idempotent double-entry INCOME transaction posting backed by @@unique([paymentId, type])
  const existingLedgerEntry = await tx.transaction.findFirst({
    where: {
      paymentId: payment.id,
      type: "INCOME",
    },
    select: { id: true },
  });

  let transactionId = existingLedgerEntry?.id ?? null;
  if (!existingLedgerEntry) {
    const methodLabel = payment.method.replace(/_/g, " ");
    const trxSuffix = payment.trxId ? ` · TrxID: ${payment.trxId}` : "";
    try {
      const createdTx = await tx.transaction.create({
        data: {
          type: "INCOME",
          amount: toPrismaDecimal(toMoney(payment.amount)),
          currency: "BDT",
          category: payment.invoice.service?.serviceType || "invoice_payment",
          description: `Invoice ${payment.invoice.invoiceNumber} payment (${methodLabel}${trxSuffix})`,
          date: parseIsoDateOnly(getDhakaTodayIso(payment.paidAt)),
          clientId: payment.clientId,
          invoiceId: payment.invoiceId,
          paymentId: payment.id,
          recordedById: verifierUserId,
        },
        select: { id: true },
      });
      transactionId = createdTx.id;
    } catch (err: unknown) {
      if (isPrismaUniqueError(err)) {
        const racedLedger = await tx.transaction.findFirst({
          where: {
            paymentId: payment.id,
            type: "INCOME",
          },
          select: { id: true },
        });
        transactionId = racedLedger?.id ?? null;
        alreadySettled = true;
      } else {
        throw err;
      }
    }
  }

  const licenseEval = payment.invoice.serviceId
    ? await evaluateServiceLicenseState(payment.invoice.serviceId, tx)
    : null;

  return {
    alreadySettled,
    paymentId: payment.id,
    verificationStatus: "VERIFIED",
    invoiceId: payment.invoiceId,
    invoiceNumber: payment.invoice.invoiceNumber,
    invoiceStatus: nextInvoiceStatus,
    paidAmount,
    totalAmount,
    installmentMarkedPaid,
    transactionId,
    licenseEval,
  };
}

/**
 * Atomically settles a verified payment inside `prisma.$transaction()` and triggers
 * the post-commit license unlock webhook if exiting SUSPENDED/GRACE.
 */
export async function settleVerifiedPayment(
  paymentId: string,
  verifierUserId: string | null
): Promise<PaymentSettlementResult> {
  const txOutcome = await prisma.$transaction((tx) =>
    settlePaymentInTx(tx, paymentId, verifierUserId)
  );
  return finalizePostCommitUnlock(txOutcome);
}

/**
 * Finalizes an outcome returned from a caller-managed transaction that invoked `settlePaymentInTx`.
 */
export async function runPostSettlementEffects(
  txOutcome: InternalSettlementOutcome
): Promise<PaymentSettlementResult> {
  return finalizePostCommitUnlock(txOutcome);
}
