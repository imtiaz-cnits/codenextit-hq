import crypto from "crypto";
import path from "path";
import { NextRequest, NextResponse } from "next/server";
import type { PaymentMethod } from "@prisma/client";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { serializeDecimal, toMoney, toPrismaDecimal } from "@/lib/billing/helpers";
import {
  assertValidBdtPayment,
  PaymentValidationError,
} from "@/lib/billing/payment-settlement";
import { verifyPublicInvoicePayToken } from "@/lib/billing/public-pay-token";
import { revalidateBillingSuite } from "@/lib/billing/revalidate";
import { sendBillingNotification } from "@/lib/notifications/dispatcher";
import { getActiveStorageDriver, getStorageProvider } from "@/lib/storage";

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const MAX_PROOF_BYTES = 5 * 1024 * 1024; // 5 MB

const ALLOWED_PROOF_MIMES = new Set<string>([
  "image/jpeg",
  "image/png",
  "image/webp",
  "application/pdf",
]);

const MIME_TO_EXT: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
  "application/pdf": "pdf",
};

const PUBLIC_METHOD_VALUES = ["BKASH", "NAGAD", "BANK_TRANSFER", "CASH"] as const;
const TRANSFER_CHANNEL_VALUES = ["NPSB", "BEFTN"] as const;

const publicProofSchema = z
  .object({
    token: z.string().trim().min(1, "Missing payment token"),
    method: z.enum(PUBLIC_METHOD_VALUES),
    amount: z.coerce.number().positive("Payment amount must be greater than 0"),
    trxId: z.string().trim().max(128).optional().nullable(),
    senderAccount: z.string().trim().max(100).optional().nullable(),
    transferChannel: z.enum(TRANSFER_CHANNEL_VALUES).optional().nullable(),
    notes: z.string().trim().max(2000).optional().nullable(),
  })
  .superRefine((val, ctx) => {
    const ref = (val.trxId ?? "").trim();
    const sender = (val.senderAccount ?? "").trim();
    if (val.method === "BKASH" || val.method === "NAGAD") {
      if (ref.length < 2) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["trxId"],
          message: `${val.method === "BKASH" ? "bKash" : "Nagad"} Transaction ID (TrxID) is required.`,
        });
      }
      if (sender.length < 3) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["senderAccount"],
          message: `Sender ${val.method === "BKASH" ? "bKash" : "Nagad"} number is required.`,
        });
      }
    } else if (val.method === "BANK_TRANSFER") {
      if (ref.length < 2) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["trxId"],
          message: "Bank Reference / Transfer ID is required.",
        });
      }
      if (sender.length < 2) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["senderAccount"],
          message: "Sender bank and account name are required.",
        });
      }
    } else if (val.method === "CASH") {
      if (sender.length < 2) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["senderAccount"],
          message: "Payer / Handed Over By name is required.",
        });
      }
    }
  });

function sanitizeFilename(rawName: string): string {
  const base = path.basename(rawName || "receipt");
  const cleaned = base.replace(/[\u0000-\u001f\u007f"\\/:*?<>|]/g, "_").trim();
  const safe = cleaned.length > 0 ? cleaned : "receipt";
  return safe.length > 255 ? safe.slice(0, 255) : safe;
}

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  let uploadedKeyToCleanup: string | null = null;
  const driver = getActiveStorageDriver();
  const provider = getStorageProvider(driver);

  try {
    const { id } = await context.params;
    if (!id || !UUID_REGEX.test(id)) {
      return NextResponse.json({ error: "Invalid invoice ID" }, { status: 400 });
    }

    let formData: FormData;
    try {
      formData = await req.formData();
    } catch {
      return NextResponse.json(
        { error: "Invalid multipart/form-data payload" },
        { status: 400 }
      );
    }

    const tokenParam =
      typeof formData.get("token") === "string"
        ? (formData.get("token") as string)
        : req.nextUrl.searchParams.get("token") ?? "";

    if (!verifyPublicInvoicePayToken(id, tokenParam)) {
      return NextResponse.json(
        { error: "Invalid or unauthorized payment link token" },
        { status: 401 }
      );
    }

    const rawTrxField =
      typeof formData.get("trxId") === "string"
        ? (formData.get("trxId") as string)
        : typeof formData.get("transactionRef") === "string"
          ? (formData.get("transactionRef") as string)
          : null;
    const rawTransferChannel =
      typeof formData.get("transferChannel") === "string"
        ? (formData.get("transferChannel") as string).trim().toUpperCase()
        : "";

    const parsed = publicProofSchema.safeParse({
      token: tokenParam,
      method: formData.get("method"),
      amount: formData.get("amount"),
      trxId: rawTrxField,
      senderAccount:
        typeof formData.get("senderAccount") === "string"
          ? formData.get("senderAccount")
          : null,
      transferChannel:
        rawTransferChannel === "NPSB" || rawTransferChannel === "BEFTN"
          ? rawTransferChannel
          : null,
      notes: typeof formData.get("notes") === "string" ? formData.get("notes") : null,
    });

    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Invalid payment proof details" },
        { status: 400 }
      );
    }

    const input = parsed.data;
    const cleanedTrxId = (input.trxId ?? "").trim() || null;
    const cleanedSender = (input.senderAccount ?? "").trim() || null;
    const rawNote = (input.notes ?? "").trim();
    const channelPrefix =
      input.method === "BANK_TRANSFER" && input.transferChannel
        ? `[${input.transferChannel}]`
        : "";
    const finalNotes = channelPrefix
      ? rawNote
        ? `${channelPrefix} ${rawNote}`
        : channelPrefix
      : rawNote || null;

    const [invoice, verifiedAgg] = await Promise.all([
      prisma.invoice.findUnique({
        where: { id },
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
          invoiceId: id,
          verificationStatus: "VERIFIED",
        },
        _sum: { amount: true },
      }),
    ]);

    if (!invoice || invoice.status === "DRAFT") {
      return NextResponse.json({ error: "Invoice not found" }, { status: 404 });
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
        paymentCurrency: "BDT",
      });
    } catch (err: unknown) {
      if (err instanceof PaymentValidationError) {
        return NextResponse.json({ error: err.message }, { status: 409 });
      }
      throw err;
    }

    const fileEntry = formData.get("proofFile");
    let proofMeta: {
      storageKey: string;
      originalName: string;
      mimeType: string;
      sizeBytes: number;
    } | null = null;

    if (fileEntry instanceof File && fileEntry.size > 0) {
      if (fileEntry.size > MAX_PROOF_BYTES) {
        return NextResponse.json(
          { error: "Receipt file exceeds maximum allowed size of 5 MB." },
          { status: 413 }
        );
      }

      const normalizedMime = fileEntry.type.split(";")[0].trim().toLowerCase();
      if (!ALLOWED_PROOF_MIMES.has(normalizedMime)) {
        return NextResponse.json(
          { error: "Only JPG, PNG, WEBP images or PDF files are allowed." },
          { status: 400 }
        );
      }

      const ext = MIME_TO_EXT[normalizedMime];
      const buffer = Buffer.from(await fileEntry.arrayBuffer());
      if (buffer.byteLength <= 0 || buffer.byteLength > MAX_PROOF_BYTES) {
        return NextResponse.json(
          { error: "Receipt file size must be between 1 byte and 5 MB." },
          { status: 413 }
        );
      }

      const now = new Date();
      const yyyy = String(now.getUTCFullYear());
      const mm = String(now.getUTCMonth() + 1).padStart(2, "0");
      const storageKey = `payment_proof/${yyyy}/${mm}/${crypto.randomUUID()}.${ext}`;

      const stored = await provider.put({
        storageKey,
        body: buffer,
        contentType: normalizedMime,
      });
      uploadedKeyToCleanup = stored.storageKey;
      proofMeta = {
        storageKey: stored.storageKey,
        originalName: sanitizeFilename(fileEntry.name),
        mimeType: normalizedMime,
        sizeBytes: stored.sizeBytes,
      };
    }

    const payment = await prisma.$transaction(async (tx) => {
      let proofFileId: string | null = null;
      if (proofMeta) {
        const storedRecord = await tx.storedFile.create({
          data: {
            driver,
            storageKey: proofMeta.storageKey,
            originalName: proofMeta.originalName,
            mimeType: proofMeta.mimeType,
            sizeBytes: proofMeta.sizeBytes,
            scope: "PAYMENT_PROOF",
            entityId: null,
            uploadedById: null,
          },
          select: { id: true },
        });
        proofFileId = storedRecord.id;
      }

      const createdPayment = await tx.payment.create({
        data: {
          invoiceId: invoice.id,
          clientId: invoice.clientId,
          amount: toPrismaDecimal(input.amount),
          currency: "BDT",
          method: input.method as PaymentMethod,
          source: "CLIENT_PROOF",
          verificationStatus: "PENDING",
          trxId: cleanedTrxId,
          senderAccount: cleanedSender,
          proofFileId,
          paidAt: new Date(),
          notes: finalNotes,
        },
        select: { id: true, verificationStatus: true },
      });

      if (proofFileId) {
        await tx.storedFile.update({
          where: { id: proofFileId },
          data: { entityId: createdPayment.id },
        });
      }

      return createdPayment;
    });
    uploadedKeyToCleanup = null;

    const clientDisplay = invoice.client.companyName || invoice.client.name;
    const refText = cleanedTrxId
      ? `Ref: ${channelPrefix ? `${channelPrefix} ` : ""}${cleanedTrxId}`
      : cleanedSender
        ? `Payer: ${cleanedSender}`
        : "Cash handover";
    await sendBillingNotification({
      idempotencyKey: `public_pay_proof_${payment.id}`,
      channel: "IN_APP",
      recipient: "ADMINS",
      subject: `Payment Proof Submitted (${invoice.invoiceNumber})`,
      message: `${clientDisplay} submitted ${toMoney(input.amount)} BDT via ${input.method.replace(/_/g, " ")} (${refText}) from the public payment link. Awaiting verification.`,
      entityType: "PAYMENT",
      entityId: payment.id,
      link: "/finance/invoices",
      inAppType: "info",
    });

    revalidateBillingSuite([`/pay/invoice/${invoice.id}`]);

    return NextResponse.json(
      {
        ok: true,
        paymentId: payment.id,
        invoiceNumber: invoice.invoiceNumber,
        verificationStatus: payment.verificationStatus,
      },
      { status: 201 }
    );
  } catch (err: unknown) {
    if (uploadedKeyToCleanup) {
      await provider.delete(uploadedKeyToCleanup).catch((cleanupErr: unknown) => {
        console.error("Failed to clean up orphaned public payment proof:", cleanupErr);
      });
    }
    console.error("POST /api/public/pay-invoice/[id] error:", err);
    return NextResponse.json(
      { error: "Failed to submit payment proof. Please try again." },
      { status: 500 }
    );
  }
}
