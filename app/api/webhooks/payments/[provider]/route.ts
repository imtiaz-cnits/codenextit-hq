import { NextRequest, NextResponse } from "next/server";
import type { PaymentMethod, Prisma } from "@prisma/client";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import {
  hmacSha256Hex,
  isPrismaUniqueError,
  serializeDecimal,
  timingSafeStringEqual,
  toPrismaDecimal,
} from "@/lib/billing/helpers";
import {
  assertValidBdtPayment,
  PaymentValidationError,
  settleVerifiedPayment,
} from "@/lib/billing/payment-settlement";

const SUPPORTED_PROVIDERS = new Set(["bkash", "sslcommerz", "generic"]);

const PAYMENT_METHOD_VALUES = [
  "BKASH",
  "NAGAD",
  "ROCKET",
  "BANK_TRANSFER",
  "CASH",
  "GATEWAY_ONLINE",
  "OTHER",
] as const;

const webhookPayloadSchema = z
  .object({
    invoiceId: z.string().uuid().optional(),
    invoiceNumber: z.string().trim().min(1).max(64).optional(),
    amount: z.coerce.number().positive("Payment amount must be positive"),
    currency: z.string().trim().min(3).max(10).optional(),
    gatewayRef: z.string().trim().min(1, "gatewayRef is required").max(191),
    trxId: z.string().trim().max(128).optional().nullable(),
    senderAccount: z.string().trim().max(100).optional().nullable(),
    method: z.enum(PAYMENT_METHOD_VALUES).optional(),
    paidAt: z.string().trim().optional(),
    rawPayload: z.record(z.string(), z.unknown()).optional(),
  })
  .refine((val) => Boolean(val.invoiceId || val.invoiceNumber), {
    message: "Either invoiceId or invoiceNumber is required",
  });

function resolveDefaultMethod(provider: string): PaymentMethod {
  if (provider === "bkash") return "BKASH";
  return "GATEWAY_ONLINE";
}

function extractSignatureHeader(req: NextRequest): string | null {
  const raw =
    req.headers.get("x-cnit-signature") ??
    req.headers.get("x-webhook-signature") ??
    req.headers.get("x-signature");
  if (!raw) return null;
  const trimmed = raw.trim();
  return trimmed.toLowerCase().startsWith("sha256=") ? trimmed.slice(7).trim() : trimmed;
}

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ provider: string }> }
) {
  try {
    const { provider: rawProvider } = await context.params;
    const provider = rawProvider.trim().toLowerCase();
    if (!SUPPORTED_PROVIDERS.has(provider)) {
      return NextResponse.json(
        { error: `Unsupported payment webhook provider "${rawProvider}"` },
        { status: 400 }
      );
    }

    const secret = process.env.PAYMENT_WEBHOOK_SECRET?.trim();
    if (!secret) {
      return NextResponse.json(
        { error: "PAYMENT_WEBHOOK_SECRET is not configured on the server" },
        { status: 503 }
      );
    }

    const providedSignature = extractSignatureHeader(req);
    if (!providedSignature) {
      return NextResponse.json({ error: "Missing webhook signature header" }, { status: 401 });
    }

    const rawBody = await req.text();
    const expectedSignature = hmacSha256Hex(secret, rawBody);
    if (!timingSafeStringEqual(providedSignature.toLowerCase(), expectedSignature.toLowerCase())) {
      return NextResponse.json({ error: "Invalid webhook signature" }, { status: 401 });
    }

    let jsonBody: unknown;
    try {
      jsonBody = JSON.parse(rawBody);
    } catch {
      return NextResponse.json({ error: "Invalid JSON payload" }, { status: 400 });
    }

    const parsed = webhookPayloadSchema.safeParse(jsonBody);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Invalid webhook payload" },
        { status: 400 }
      );
    }

    const input = parsed.data;
    const normalizedCurrency = (input.currency ?? "BDT").trim().toUpperCase();
    if (normalizedCurrency !== "BDT") {
      return NextResponse.json(
        { error: `Only BDT (৳) payments are supported (received ${normalizedCurrency})` },
        { status: 400 }
      );
    }

    const normalizedGatewayRef = `${provider}:${input.gatewayRef}`;

    // Strict idempotency check by unique gatewayRef
    const existingPayment = await prisma.payment.findUnique({
      where: { gatewayRef: normalizedGatewayRef },
      select: { id: true, verificationStatus: true, invoiceId: true },
    });

    if (existingPayment) {
      if (existingPayment.verificationStatus === "VERIFIED") {
        return NextResponse.json(
          {
            ok: true,
            idempotent: true,
            paymentId: existingPayment.id,
            invoiceId: existingPayment.invoiceId,
          },
          { status: 200 }
        );
      }

      if (existingPayment.verificationStatus === "REJECTED") {
        return NextResponse.json(
          { error: "Payment with this gatewayRef was previously rejected" },
          { status: 409 }
        );
      }

      try {
        const settledExisting = await settleVerifiedPayment(existingPayment.id, null);
        return NextResponse.json(
          { ok: true, idempotent: true, settlement: settledExisting },
          { status: 200 }
        );
      } catch (err: unknown) {
        if (err instanceof PaymentValidationError) {
          return NextResponse.json({ error: err.message }, { status: 409 });
        }
        throw err;
      }
    }

    const invoice = input.invoiceId
      ? await prisma.invoice.findUnique({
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
        })
      : await prisma.invoice.findUnique({
          where: { invoiceNumber: input.invoiceNumber! },
          select: {
            id: true,
            invoiceNumber: true,
            clientId: true,
            currency: true,
            status: true,
            totalAmount: true,
            paidAmount: true,
          },
        });

    if (!invoice) {
      return NextResponse.json({ error: "Target invoice not found" }, { status: 404 });
    }

    const verifiedAgg = await prisma.payment.aggregate({
      where: {
        invoiceId: invoice.id,
        verificationStatus: "VERIFIED",
      },
      _sum: { amount: true },
    });

    try {
      assertValidBdtPayment({
        invoiceNumber: invoice.invoiceNumber,
        invoiceStatus: invoice.status,
        invoiceCurrency: invoice.currency,
        invoiceTotal: serializeDecimal(invoice.totalAmount),
        invoicePaid: Math.max(
          serializeDecimal(invoice.paidAmount),
          serializeDecimal(verifiedAgg._sum.amount)
        ),
        paymentAmount: input.amount,
        paymentCurrency: normalizedCurrency,
      });
    } catch (err: unknown) {
      if (err instanceof PaymentValidationError) {
        return NextResponse.json({ error: err.message }, { status: 409 });
      }
      throw err;
    }

    const paidAt = input.paidAt ? new Date(input.paidAt) : new Date();
    const validPaidAt = Number.isNaN(paidAt.getTime()) ? new Date() : paidAt;
    const payloadJson = (input.rawPayload ?? jsonBody) as Prisma.InputJsonValue;

    let paymentId: string;
    try {
      const created = await prisma.payment.create({
        data: {
          invoiceId: invoice.id,
          clientId: invoice.clientId,
          amount: toPrismaDecimal(input.amount),
          currency: "BDT",
          method: input.method ?? resolveDefaultMethod(provider),
          source: "AUTO_GATEWAY",
          verificationStatus: "PENDING",
          trxId: input.trxId ?? input.gatewayRef,
          senderAccount: input.senderAccount ?? null,
          gatewayRef: normalizedGatewayRef,
          gatewayPayload: payloadJson,
          paidAt: validPaidAt,
          notes: `Auto-verified via ${provider} webhook`,
        },
        select: { id: true },
      });
      paymentId = created.id;
    } catch (err: unknown) {
      if (isPrismaUniqueError(err)) {
        const raced = await prisma.payment.findUnique({
          where: { gatewayRef: normalizedGatewayRef },
          select: { id: true, invoiceId: true, verificationStatus: true },
        });
        if (raced) {
          if (raced.verificationStatus === "REJECTED") {
            return NextResponse.json(
              { error: "Payment with this gatewayRef was previously rejected" },
              { status: 409 }
            );
          }
          return NextResponse.json(
            {
              ok: true,
              idempotent: true,
              paymentId: raced.id,
              invoiceId: raced.invoiceId,
            },
            { status: 200 }
          );
        }
      }
      throw err;
    }

    try {
      const settlement = await settleVerifiedPayment(paymentId, null);
      return NextResponse.json(
        {
          ok: true,
          idempotent: false,
          provider,
          settlement,
        },
        { status: 200 }
      );
    } catch (err: unknown) {
      if (err instanceof PaymentValidationError) {
        return NextResponse.json({ error: err.message }, { status: 409 });
      }
      throw err;
    }
  } catch (err: unknown) {
    console.error("POST /api/webhooks/payments/[provider] error:", err);
    return NextResponse.json({ error: "Webhook processing failed" }, { status: 500 });
  }
}
