import type { InvoiceStatus } from "@prisma/client";
import type { SerializedInvoiceDetail } from "@/app/actions/invoices";
import type { SerializedQuote } from "@/app/actions/quotes";

export function buildQuoteStudioDetail(quote: SerializedQuote): SerializedInvoiceDetail {
  return {
    id: quote.id,
    invoiceNumber: quote.number,
    title: quote.title,
    clientId: quote.clientId ?? "",
    clientName: quote.clientName || quote.clientContact || "Client",
    serviceId: quote.projectId,
    serviceName: quote.projectName,
    currency: quote.currency,
    subtotal: quote.subtotal,
    discount: 0,
    tax: quote.taxAmount,
    taxRate: quote.taxRate,
    totalAmount: quote.totalAmount,
    paidAmount: 0,
    dueAmount: quote.totalAmount,
    issueDate: quote.issuedAt,
    dueDate: quote.validUntil || quote.issuedAt,
    status: (quote.status === "ACCEPTED" ? "SENT" : "DRAFT") as InvoiceStatus,
    notes: quote.notes,
    paidAt: null,
    pendingPaymentsCount: 0,
    installment: null,
    createdAt: quote.createdAt,
    client: {
      id: quote.clientId ?? "",
      name: quote.clientContact || quote.clientName || "Client",
      companyName: quote.clientName || quote.clientContact || "Client",
      email: quote.clientEmail,
      phone: quote.clientPhone,
      address: quote.clientAddress,
      vatBin: quote.clientVatBin,
    },
    items: quote.items.map((it) => ({
      id: it.id,
      description: it.description,
      quantity: it.quantity,
      unitPrice: it.unitPrice,
      lineTotal: it.lineTotal,
      position: it.position,
    })),
    payments: [],
  };
}
