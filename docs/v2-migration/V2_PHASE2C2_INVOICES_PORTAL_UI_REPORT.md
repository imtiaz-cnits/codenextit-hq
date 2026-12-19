# CodeNext IT HQ — v2 Phase 2C-2 Invoices, Payment Verification & Client Portal UI Report

**Date:** December 19, 2026  
**Branch:** `v2-prisma-mysql` (completes Phase 2 end-to-end: Foundation + Auth + Billing Engine + Billing/Kill-Switch/Invoices/Portal UI)  
**Scope:** Admin Invoices & Pending Payment Proof Verification Queue (`/finance/invoices`), Client Portal Invoices & Proof Upload (`/portal/invoices`), and PDF BDT Currency (`৳`) Rendering Fix (`lib/pdf/`)

---

## 1. Executive Summary

Phase 2C-2 completes the v2 Unified Billing & Dual-Verification Payments UI layer and eliminates the jsPDF WinAnsi `৳` currency glyph corruption bug across all exported Invoices, Receipts, and Quotations. Both `/finance/invoices` and `/portal/invoices` are migrated off legacy Supabase onto thin React Server Components + modular client components powered by Prisma v2 Server Actions.

### Key Compliance & Verification Results
- **Type Check (`npx next typegen && npx tsc --noEmit`):** **Passed (0 errors)** across the entire codebase.
- **Zero `any` Types:** **0** explicit `any` occurrences across all **19** created/modified files.
- **Zero Native Date Inputs:** **0** `<input type="date">` elements — every date picker uses `<FlatDatePicker>`.
- **Zero Browser `confirm()` Calls:** All confirmable actions (`Void Invoice`, `Approve & Settle`) use `shadcn/ui` `<AlertDialog>`.
- **PDF BDT Currency Smoke Test:** Passed — `formatPdfCurrency(12500, "BDT")` outputs `"BDT 12,500.00"` and `formatPdfCurrency(150.5, "USD")` outputs `"USD 150.50"`; generated Invoice (`9,795` bytes) and Receipt (`7,632` bytes) PDFs verified to contain crisp ASCII-safe `"BDT ..."` totals with zero garbled `৳` characters.
- **Thin RSC Pages:** `app/(staff)/finance/invoices/page.tsx` (**65 lines**) and `app/(client)/portal/invoices/page.tsx` (**54 lines**).

---

## 2. File Inventory & Line Counts (19 Files)

### 2.1 PDF Currency Fix & v2 Adapters (`lib/pdf/`)
| File | Lines | Purpose |
|---|---|---|
| `lib/pdf/engine.ts` | 292 | Added WinAnsi-safe `formatPdfCurrency(amount, currency)` (`"BDT 12,500.00"` / `"USD 150.00"`) and applied it across `drawItemsTable()` |
| `lib/pdf/types.ts` | 55 | Added optional `discount?: number` to `PdfInvoice` |
| `lib/pdf/invoice.ts` | 103 | Updated all monetary fields to `formatPdfCurrency()`; renders Discount line item when `> 0` |
| `lib/pdf/receipt.ts` | 117 | Updated all receipt totals to `formatPdfCurrency()`; displays `PAID` vs `PARTIAL` status accurately |
| `lib/pdf/quote.ts` | 77 | Updated quotation totals to `formatPdfCurrency()` |
| `lib/pdf/bulk.ts` | 53 | Removed legacy explicit `any` on merged PDF page loop |
| `lib/pdf/v2-helpers.ts` | 111 | Clean Prisma v2 → PDF adapters (`downloadV2InvoicePdf`, `downloadV2ReceiptPdf`, `downloadPortalInvoicePdf`, `downloadPortalReceiptPdf`) |

### 2.2 Admin Invoices & Pending Payment Verification Queue (`/finance/invoices`)
| File | Lines | Purpose |
|---|---|---|
| `app/actions/invoices.ts` | 554 | Enriched `SerializedInvoiceDetail` with `installment` & `client.vatBin`, and `SerializedClientPortalInvoice` with `subtotal`, `discount`, `taxRate`, `tax`, `paidAt`, `notes` for PDF export |
| `app/actions/payments.ts` | 358 | Enriched `SerializedPendingPayment` with `proofMimeType` & `proofFileName` for inline image vs. PDF receipt previews |
| `app/(staff)/finance/invoices/page.tsx` | 65 | Thin RSC (`requireModule("finance_invoices")`) loading invoices, pending proofs, active clients, and active services concurrently via `Promise.all()` |
| `components/invoices/invoices-view.tsx` | 344 | 5 KPI cards (Total Billed, Collected, Outstanding, Overdue, clickable amber Pending Proofs card), responsive 6-tab `TabsList` with Lucide icons & live pending badge, search |
| `components/invoices/invoices-list.tsx` | 302 | Desktop `<Table>` (`hidden md:block`) + stacked mobile card layout (`md:hidden`) with View Details, Record Payment, Invoice PDF & Receipt PDF actions |
| `components/invoices/invoice-form-sheet.tsx` | 470 | Fixed-header/footer `<Sheet>` calling `createManualInvoice`: client selector, dynamically filtered linked service selector, `<FlatDatePicker>` dates, line items builder, discount/tax%, live Grand Total preview, `DRAFT`/`SENT` status |
| `components/invoices/invoice-detail-sheet.tsx` | 475 | Slide-over ledger displaying line items, linked service/installment badges, complete Payment Ledger History (`Admin` / `Client Proof` / `Auto Gateway`, `trxId`, `paidAt`, proof file link), `Mark Sent`, `Void` (`<AlertDialog>`), `Record Payment`, and Invoice/Receipt PDF downloads |
| `components/invoices/record-payment-dialog.tsx` | 215 | Compact `p-5` `<Dialog>` calling `recordAdminPayment` with `<FlatDatePicker>`, partial/full support, and auto-unlock toast feedback |
| `components/invoices/pending-payments-panel.tsx` | 491 | Dedicated Pending Proofs queue (Desktop `<Table>` + mobile cards), inline **Inspect Proof** `<Dialog>` (`<img>` preview or PDF open/download link via `/api/files/{id}`), **Approve & Settle** `<AlertDialog>` (atomic ledger + license auto-unlock feedback), and **Reject** `<Dialog>` requiring a rejection reason |

### 2.3 Client Portal Invoices & Payment Proof Submission (`/portal/invoices`)
| File | Lines | Purpose |
|---|---|---|
| `app/(client)/portal/invoices/page.tsx` | 54 | Thin RSC (`requireClientPortal()`) concurrently fetching client-scoped non-draft invoices and client billing profile via `Promise.all()` |
| `components/portal/portal-invoices-view.tsx` | 524 | Summary KPI cards (Total Billed, Total Paid, Outstanding Balance, Pending Verification), Desktop `<Table>` + mobile cards with live `Proof Under Review` / `Proof Rejected` (+ rejection reason) indicators, breakdown modal, Invoice/Receipt PDF downloads, and **Submit Proof** trigger |
| `components/portal/payment-proof-sheet.tsx` | 362 | Fixed-header/footer `<Sheet>` with invoice remaining due summary, partial/full amount, method, required `trxId`, sender account, notes, and secure file uploader (`POST /api/files/upload` with `scope: "PAYMENT_PROOF"`, `entityId: invoice.id`, PNG/JPG/WEBP/PDF ≤ 10 MB, thumbnail preview) wired into `submitClientPaymentProof()` |

---

## 3. End-to-End Phase 2 Verification Checklist (Local Laragon `cnit_hq_v2`)

All Phase 2 workflows are now live and ready for local browser verification:
1. **`/clients`:** Create/edit a client and inspect totals & linked services.
2. **`/billing/services`:** Create a Recurring or Installment service and generate a 1-click invoice.
3. **`/billing/licenses`:** Provision a license, copy the one-time key, test `+3 / +7 / +14 Days` grace override, and inspect the Integration Guide.
4. **`/portal/invoices`:** Sign in as a linked client portal user, upload a bKash/Bank receipt image or PDF, and submit proof (`PENDING`).
5. **`/finance/invoices`:** Open **Pending Proofs**, inspect the uploaded image/PDF, click **Approve & Settle** (verifying invoice status update, `INCOME` ledger transaction, and automatic software license unlock), and download crisp BDT Invoice & Receipt PDFs.

---

## 4. Next Up (Phase 3)

- Migrate remaining active operational modules off Supabase to Prisma v2 (`Attendance`, `Leave`, `Payroll`, `Vault`, `Notes`, `Domains`, `Reminders`, `Generator Logs`, `Transactions`, `Settings`).
- Build the one-time non-destructive Supabase → MySQL UUID-preserving data migration script.
- Provide copy-paste **Fail-Open License Middleware** snippets for Laravel and Next.js client apps.
