import type { InvoiceStatus, LicenseStatus, VerificationStatus } from "@prisma/client";
import { prisma } from "../prisma";
import {
  getDhakaTodayIso,
  parseIsoDateOnly,
  serializeDecimal,
  toMoney,
  toPrismaDecimal,
} from "./helpers";
import {
  evaluateServiceLicenseState,
  triggerLicenseUnlockWebhook,
  type UnlockWebhookResult,
} from "./license-engine";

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

/**
 * Atomically settles a verified payment inside `prisma.$transaction()`:
 * 1. Guards against double-settlement (strictly idempotent).
 * 2. Marks Payment as `VERIFIED`.
 * 3. Recomputes total verified payments on the Invoice (`PAID` vs `PARTIAL`).
 * 4. Marks linked `ProjectInstallment` as `PAID` when invoice is fully paid.
 * 5. Posts a single `INCOME` entry in the double-entry `Transaction` ledger.
 * 6. Re-evaluates service-level `SoftwareInstance` license state.
 * 7. Post-commit: fires non-blocking unlock webhook if transitioning out of SUSPENDED/GRACE.
 */
export async function settleVerifiedPayment(
  paymentId: string,
  verifierUserId: string | null
): Promise<PaymentSettlementResult> {
  const txOutcome = await prisma.$transaction(async (tx) => {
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
      throw new Error("Payment record not found.");
    }

    if (payment.verificationStatus === "REJECTED") {
      throw new Error("Cannot verify a payment that has already been rejected.");
    }

    if (payment.invoice.status === "VOID") {
      throw new Error("Cannot settle payment against a VOID invoice.");
    }

    const wasAlreadyVerified = payment.verificationStatus === "VERIFIED";
    const now = new Date();

    if (!wasAlreadyVerified) {
      await tx.payment.update({
        where: { id: payment.id },
        data: {
          verificationStatus: "VERIFIED",
          verifiedById: verifierUserId,
          verifiedAt: now,
          rejectionReason: null,
        },
      });
    }

    // Recompute authoritative paid total from all VERIFIED payments on this invoice
    const verifiedAgg = await tx.payment.aggregate({
      where: {
        invoiceId: payment.invoiceId,
        verificationStatus: "VERIFIED",
      },
      _sum: { amount: true },
    });

    const totalAmount = serializeDecimal(payment.invoice.totalAmount);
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

    // Idempotent double-entry INCOME transaction posting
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
      const createdTx = await tx.transaction.create({
        data: {
          type: "INCOME",
          amount: toPrismaDecimal(toMoney(payment.amount)),
          currency: payment.currency,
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
    }

    const licenseEval = payment.invoice.serviceId
      ? await evaluateServiceLicenseState(payment.invoice.serviceId, tx)
      : null;

    return {
      alreadySettled: wasAlreadyVerified,
      paymentId: payment.id,
      verificationStatus: "VERIFIED" as VerificationStatus,
      invoiceId: payment.invoiceId,
      invoiceNumber: payment.invoice.invoiceNumber,
      invoiceStatus: nextInvoiceStatus,
      paidAmount,
      totalAmount,
      installmentMarkedPaid,
      transactionId,
      licenseEval,
    };
  });

  // Post-commit: trigger instant cache-clear unlock webhook if instance exited SUSPENDED/GRACE
  let unlockWebhookResult: UnlockWebhookResult | null = null;
  const licenseEval = txOutcome.licenseEval;
  const transitionedToUnlocked = Boolean(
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
