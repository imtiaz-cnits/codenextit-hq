import type {
  SerializedClientPortalInvoice,
  SerializedInvoiceDetail,
} from "@/app/actions/invoices";
import type { PdfClient, PdfInvoice, PdfLineItem } from "./types";

function mapDetailToPdfInvoice(detail: SerializedInvoiceDetail): PdfInvoice {
  return {
    number: detail.invoiceNumber,
    title: detail.title,
    status: detail.status,
    currency: detail.currency,
    subtotal: detail.subtotal,
    discount: detail.discount,
    tax_rate: detail.taxRate,
    tax_amount: detail.tax,
    total: detail.totalAmount,
    paid_amount: detail.paidAmount,
    issued_at: detail.issueDate,
    due_at: detail.dueDate,
    paid_at: detail.paidAt,
    notes: detail.notes,
  };
}

function mapDetailToPdfClient(detail: SerializedInvoiceDetail): PdfClient {
  return {
    company_name: detail.client.companyName || detail.client.name,
    contact_person: detail.client.name,
    email: detail.client.email,
    phone: detail.client.phone,
    address: detail.client.address,
    vat_bin: detail.client.vatBin,
  };
}

function mapItemsToPdfItems(
  items: Array<{ description: string; quantity: number; unitPrice: number; lineTotal: number }>
): PdfLineItem[] {
  return items.map((item) => ({
    description: item.description,
    quantity: item.quantity,
    unit_price: item.unitPrice,
    amount: item.lineTotal,
  }));
}

export async function downloadV2InvoicePdf(detail: SerializedInvoiceDetail): Promise<void> {
  const { downloadInvoicePdf } = await import("./invoice");
  await downloadInvoicePdf(
    mapDetailToPdfInvoice(detail),
    mapItemsToPdfItems(detail.items),
    mapDetailToPdfClient(detail)
  );
}

export async function downloadV2ReceiptPdf(detail: SerializedInvoiceDetail): Promise<void> {
  const { downloadReceiptPdf } = await import("./receipt");
  const latestVerified = detail.payments.find((p) => p.verificationStatus === "VERIFIED");
  await downloadReceiptPdf({
    invoice: mapDetailToPdfInvoice(detail),
    client: mapDetailToPdfClient(detail),
    amountPaid: detail.paidAmount,
    paidAt: latestVerified?.paidAt ?? detail.paidAt ?? new Date().toISOString(),
    paymentMethod: latestVerified ? latestVerified.method.replace(/_/g, " ") : "Verified Payment",
    reference: latestVerified?.trxId ?? null,
  });
}

function mapPortalToPdfInvoice(inv: SerializedClientPortalInvoice): PdfInvoice {
  return {
    number: inv.invoiceNumber,
    title: inv.title,
    status: inv.status,
    currency: inv.currency,
    subtotal: inv.subtotal,
    discount: inv.discount,
    tax_rate: inv.taxRate,
    tax_amount: inv.tax,
    total: inv.totalAmount,
    paid_amount: inv.paidAmount,
    issued_at: inv.issueDate,
    due_at: inv.dueDate,
    paid_at: inv.paidAt,
    notes: inv.notes,
  };
}

export async function downloadPortalInvoicePdf(
  inv: SerializedClientPortalInvoice,
  client: PdfClient | null
): Promise<void> {
  const { downloadInvoicePdf } = await import("./invoice");
  await downloadInvoicePdf(mapPortalToPdfInvoice(inv), mapItemsToPdfItems(inv.items), client);
}

export async function downloadPortalReceiptPdf(
  inv: SerializedClientPortalInvoice,
  client: PdfClient | null
): Promise<void> {
  const { downloadReceiptPdf } = await import("./receipt");
  const latestVerified = inv.payments.find((p) => p.verificationStatus === "VERIFIED");
  await downloadReceiptPdf({
    invoice: mapPortalToPdfInvoice(inv),
    client,
    amountPaid: inv.paidAmount,
    paidAt: latestVerified?.paidAt ?? inv.paidAt ?? new Date().toISOString(),
    paymentMethod: latestVerified ? latestVerified.method.replace(/_/g, " ") : "Verified Payment",
    reference: latestVerified?.trxId ?? null,
  });
}
