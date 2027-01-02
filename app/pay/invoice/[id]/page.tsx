import type { Metadata } from "next";
import { notFound } from "next/navigation";
import {
  formatDateOnlyIso,
  serializeDecimal,
  toMoney,
} from "@/lib/billing/helpers";
import { verifyPublicInvoicePayToken } from "@/lib/billing/public-pay-token";
import { prisma } from "@/lib/prisma";
import {
  PublicPayInvoiceView,
  type PublicPayInvoiceData,
} from "@/components/invoices/public-pay-invoice-view";

export const dynamic = "force-dynamic";

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

interface PublicPayInvoicePageProps {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ token?: string }>;
}

export async function generateMetadata({
  params,
  searchParams,
}: PublicPayInvoicePageProps): Promise<Metadata> {
  const [{ id }, resolvedSearch] = await Promise.all([params, searchParams]);
  const token = resolvedSearch.token?.trim() ?? "";

  if (!UUID_REGEX.test(id) || !verifyPublicInvoicePayToken(id, token)) {
    return { title: "Invoice Payment · CodeNext IT" };
  }

  const inv = await prisma.invoice.findUnique({
    where: { id },
    select: { invoiceNumber: true, status: true },
  });

  if (!inv || inv.status === "DRAFT" || inv.status === "VOID") {
    return { title: "Invoice Payment · CodeNext IT" };
  }

  return {
    title: `Pay ${inv.invoiceNumber} · CodeNext IT`,
  };
}

export default async function PublicPayInvoicePage({
  params,
  searchParams,
}: PublicPayInvoicePageProps) {
  const [{ id }, resolvedSearch] = await Promise.all([params, searchParams]);
  const token = resolvedSearch.token?.trim() ?? "";

  if (!UUID_REGEX.test(id) || !verifyPublicInvoicePayToken(id, token)) {
    notFound();
  }

  const [invoice, branding] = await Promise.all([
    prisma.invoice.findUnique({
      where: { id },
      select: {
        id: true,
        invoiceNumber: true,
        title: true,
        currency: true,
        subtotal: true,
        discount: true,
        taxRate: true,
        tax: true,
        totalAmount: true,
        paidAmount: true,
        issueDate: true,
        dueDate: true,
        paidAt: true,
        status: true,
        client: {
          select: {
            name: true,
            companyName: true,
          },
        },
        service: {
          select: {
            name: true,
          },
        },
        items: {
          orderBy: { position: "asc" },
          select: {
            id: true,
            description: true,
            quantity: true,
            unitPrice: true,
            lineTotal: true,
          },
        },
        payments: {
          where: { verificationStatus: { in: ["PENDING", "VERIFIED"] } },
          orderBy: { createdAt: "desc" },
          select: {
            id: true,
            amount: true,
            currency: true,
            method: true,
            verificationStatus: true,
            trxId: true,
            paidAt: true,
          },
        },
      },
    }),
    prisma.workspaceSetting.findUnique({
      where: { singletonKey: "default" },
      select: {
        companyName: true,
        website: true,
        email: true,
        phone: true,
        logoUrl: true,
        paymentInstructions: true,
      },
    }),
  ]);

  if (!invoice || invoice.status === "DRAFT" || invoice.status === "VOID") {
    notFound();
  }

  const totalAmount = serializeDecimal(invoice.totalAmount);
  const paidAmount = serializeDecimal(invoice.paidAmount);
  const remainingAmount = toMoney(Math.max(0, totalAmount - paidAmount));

  const pendingPayments = invoice.payments
    .filter((p) => p.verificationStatus === "PENDING")
    .map((p) => ({
      id: p.id,
      amount: serializeDecimal(p.amount),
      currency: p.currency,
      method: p.method,
      trxId: p.trxId,
      paidAt: p.paidAt.toISOString(),
    }));

  const verifiedPayments = invoice.payments
    .filter((p) => p.verificationStatus === "VERIFIED")
    .map((p) => ({
      id: p.id,
      amount: serializeDecimal(p.amount),
      currency: p.currency,
      method: p.method,
      trxId: p.trxId,
      paidAt: p.paidAt.toISOString(),
    }));

  const data: PublicPayInvoiceData = {
    id: invoice.id,
    token,
    invoiceNumber: invoice.invoiceNumber,
    title: invoice.title,
    clientCompanyName: invoice.client.companyName || invoice.client.name,
    serviceName: invoice.service?.name ?? null,
    currency: invoice.currency,
    subtotal: serializeDecimal(invoice.subtotal),
    discount: serializeDecimal(invoice.discount),
    taxRate: serializeDecimal(invoice.taxRate),
    tax: serializeDecimal(invoice.tax),
    totalAmount,
    paidAmount,
    remainingAmount,
    issueDate: formatDateOnlyIso(invoice.issueDate),
    dueDate: formatDateOnlyIso(invoice.dueDate),
    paidAt: invoice.paidAt ? invoice.paidAt.toISOString() : null,
    status: invoice.status,
    items: invoice.items.map((it) => {
      const qty = serializeDecimal(it.quantity);
      const unit = serializeDecimal(it.unitPrice);
      const rawLine = serializeDecimal(it.lineTotal);
      return {
        id: it.id,
        description: it.description,
        quantity: qty,
        unitPrice: unit,
        lineTotal: rawLine > 0 ? rawLine : toMoney(qty * unit),
      };
    }),
    pendingPayments,
    verifiedPayments,
    branding: {
      companyName: branding?.companyName || "CodeNext IT",
      website: branding?.website || "codenextit.com.bd",
      email: branding?.email || null,
      phone: branding?.phone || null,
      logoUrl: branding?.logoUrl || null,
      paymentInstructions: branding?.paymentInstructions || null,
    },
  };

  return <PublicPayInvoiceView invoice={data} />;
}
