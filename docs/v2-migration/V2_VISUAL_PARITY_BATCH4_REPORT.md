# Visual Parity Pass — Batch 4 Report (Finance, CRM & Billing Harmonization)

**Branch:** `v2-prisma-mysql`
**Reference Design Branch / Tag:** `legacy-v1-design` (`v1.0-legacy-design`)
**Scope:** UI-only Visual Parity Pass for all **7 Finance & CRM modules** (`Clients`, `Invoices`, `Transactions`, `Financial Reports`, `Quotations`, `Leads Pipeline`, `Agreements`) plus style harmonization for the v2 **`/billing/services`** and **`/billing/licenses`** screens
**Verification Status:** `TYPEGEN_EXIT=0` · `TSC_EXIT=0` · **0 backend/security files modified**

---

## 1. Executive Summary

All 7 Finance & CRM modules have been restored to match the exact visual language, KPI typography, card/table surfaces, Recharts gradient styling, Kanban pipeline columns, and compact dialogs from `legacy-v1-design`, while harmonizing the v2 Billing & Kill-Switch screens to feel 100% native alongside them.

- **Strictly UI-Only Changes:** Only **16 UI files** under `components/clients/`, `components/invoices/`, `components/finance/`, `components/crm/`, and `components/billing/` were modified. Zero changes were made to `prisma/`, `lib/`, `app/actions/`, `app/api/`, or `lib/pdf/`.
- **Build & Type Safety:** Clean `npx next typegen` + `npx tsc --noEmit` passed with **0 errors (`TYPEGEN_EXIT=0 TSC_EXIT=0`)**.
- **Rule & Design Compliance (16/16 files):**
  - `explicit_any`: **0**
  - `native_date_time_month` (`<input/Input type="date|time|month">`): **0**
  - `raw_html_controls` (`<input>`, `<textarea>`, `<table>`): **0**
  - `browser_confirm` (`confirm()`): **0** (all destructive actions use `<AlertDialog>`)
  - `supabase_import`: **0**

---

## 2. Module-by-Module Visual Parity Summary

### A. Clients (`/clients`)
- **Files:** [clients-view.tsx](file:///d:/Running%20Works/05.%20Personal%20Projects/CNIT%20Official%20Website/cnit-webapp/components/clients/clients-view.tsx), [client-list.tsx](file:///d:/Running%20Works/05.%20Personal%20Projects/CNIT%20Official%20Website/cnit-webapp/components/clients/client-list.tsx), [client-detail-dialog.tsx](file:///d:/Running%20Works/05.%20Personal%20Projects/CNIT%20Official%20Website/cnit-webapp/components/clients/client-detail-dialog.tsx)
- **Restored v1 Visual Elements:**
  - Header summary line displaying active accounts and BDT/USD lifetime value (`New client` CTA).
  - Restored v1's **Active Clients Gradient Highlights Strip** (`bg-gradient-to-br from-primary/10 via-primary/5 to-card border border-primary/25`, colored `<Avatar>` with white `<Building2 />`, contact subtitle, and Lifetime Value + currency pill).
  - Defaulted desktop layout back to v1's 4-column **Card View** with labeled `Card View` / `List View` toggle pills.
  - Restored v1 client card layout (`h-12 w-12` colored `<Avatar>`, `MoreHorizontal` quick-action menu, `text-primary/70` contact icons, colored source/category badges for `Freelancer`, `Upwork`, `Fiverr`, `Injaaz`, and `Lifetime Value` / `Outstanding Due` footer).
  - Added colored company `<Avatar>` + clickable rows to List View and rounded-2xl avatar header to `ClientDetailDialog`.
- **Preserved v2 Features:** Dynamic `+ Create New Category...`, linked services & kill-switch status inside detail dialog, soft-archive `<AlertDialog>`, and zero Supabase queries.

### B. Invoices & Pending Payment Proof Queue (`/finance/invoices`)
- **Files:** [invoices-view.tsx](file:///d:/Running%20Works/05.%20Personal%20Projects/CNIT%20Official%20Website/cnit-webapp/components/invoices/invoices-view.tsx), [invoices-list.tsx](file:///d:/Running%20Works/05.%20Personal%20Projects/CNIT%20Official%20Website/cnit-webapp/components/invoices/invoices-list.tsx), [pending-payments-panel.tsx](file:///d:/Running%20Works/05.%20Personal%20Projects/CNIT%20Official%20Website/cnit-webapp/components/invoices/pending-payments-panel.tsx)
- **Restored v1 Visual Elements:**
  - Clean `Invoices` header with multi-currency `p-5` KPI cards (`Collected (BDT)` with USD sub-caption, `Outstanding (BDT)` with red overdue sub-caption, `Total Billed (BDT)`, `Overdue`, and clickable amber-accented `Pending Proofs` queue card).
  - Desktop table card header (`All invoices ({count})`), clickable invoice rows opening `InvoiceDetailSheet`, capitalized status pills, and matching amber-tinted header on `PendingPaymentsPanel`.
- **Preserved v2 Features:** Full `Pending Proofs` verification queue (image/PDF preview, atomic `Approve & Settle` + license auto-unlock, `Reject` dialog), Record Payment dialog, and WinAnsi-safe Invoice/Receipt PDF downloads.

### C. Ledger Transactions (`/finance/transactions`)
- **Files:** [transactions-view.tsx](file:///d:/Running%20Works/05.%20Personal%20Projects/CNIT%20Official%20Website/cnit-webapp/components/finance/transactions-view.tsx)
- **Restored v1 Visual Elements:**
  - `Ledger Transactions` header and v1 subtitle.
  - Focused top 4 KPI cards (`Total Income`, `Total Expenses`, `Net Cash Balance`, `Founder Equity Due`) with dynamic `founderUserId`-backed **Founder Equity Cards** positioned cleanly inside the `Founders Equity` tab (zero hardcoded founder names).
  - Uppercase `text-[10px]` table headers (`bg-muted/30`), linked-entity icons (`<User />`, `<FileText />`), founder attribution tags, and signed mono amounts.
- **Preserved v2 Features:** 100% dynamic `founderUserId` founder equity calculations, `+ Create New Category...`, `<FlatDatePicker>` date filters, edit/delete `<AlertDialog>`, and responsive mobile cards.

### D. Financial Reports (`/finance/reports`)
- **Files:** [reports-view.tsx](file:///d:/Running%20Works/05.%20Personal%20Projects/CNIT%20Official%20Website/cnit-webapp/components/finance/reports-view.tsx)
- **Restored v1 Visual Elements:**
  - Restored v1's signature **gradient `AreaChart`** (`Income vs Operating Expenses` with `#10b981` `incomeGrad` and `#ef4444` `expenseGrad` fills, rounded card tooltip, and legend) in place of the flat bar chart.
  - Matched `Expenses by Category` donut chart card styling and added v1's `Client Outstanding Dues` card header with rose `Total Dues:` pill badge and uppercase table headers.
- **Preserved v2 Features:** `<FlatDatePicker>` range selector, dynamic `founderUserId` equity tab, Expense Categories tab, and mobile cards.

### E. Quotations (`/finance/quotes`)
- **Files:** [quotes-view.tsx](file:///d:/Running%20Works/05.%20Personal%20Projects/CNIT%20Official%20Website/cnit-webapp/components/finance/quotes-view.tsx)
- **Restored v1 Visual Elements:**
  - Added `All quotations ({count})` table CardHeader (`bg-muted/10`), `bg-muted/30` headers, v1-style `PDF` button label, clickable rows, and an itemized **Quotation Quick Preview Dialog** (`rounded-2xl`) displaying line items, subtotal/tax/total, notes, `Download PDF`, and 1-click `Convert to Invoice`.
- **Preserved v2 Features:** Full Prisma CRUD, real status updates, 1-click atomic `Convert to Invoice`, and `<AlertDialog>` confirmations.

### F. CRM Leads Pipeline & Client Agreements (`/leads`, `/crm/agreements`)
- **Files:** [leads-view.tsx](file:///d:/Running%20Works/05.%20Personal%20Projects/CNIT%20Official%20Website/cnit-webapp/components/crm/leads-view.tsx), [lead-detail-dialog.tsx](file:///d:/Running%20Works/05.%20Personal%20Projects/CNIT%20Official%20Website/cnit-webapp/components/crm/lead-detail-dialog.tsx), [agreements-view.tsx](file:///d:/Running%20Works/05.%20Personal%20Projects/CNIT%20Official%20Website/cnit-webapp/components/crm/agreements-view.tsx)
- **Restored v1 Visual Elements:**
  - **Leads:** Restored v1 Kanban header row (`Pipeline value` + `won` badge + `New lead`), `flex items-start justify-between border-l-4` stage column headers with right-aligned mono mixed-currency totals (BDT/USD separated), crisp `text-sm` card titles, `rotate-2 shadow-elegant` drag overlay, and `rounded-2xl` detail dialog.
  - **Agreements:** Restored v1 glassmorphic filter bar (`bg-card/45 backdrop-blur-sm border border-border/40 p-3.5 rounded-2xl`), capitalized status pills, milestone count pills on cards, and v1's split `border-r` Setup Fee / Advance / Maintenance / Billing Day grid inside the `rounded-2xl` detail modal.
- **Preserved v2 Features:** `@dnd-kit/core` drag-and-drop, mixed-currency totals, mobile stage selector, atomic `Convert to Client`, and 1-click installment milestone status toggles.

### G. Billing Modules Visual Harmonization (`/billing/services`, `/billing/licenses`)
- **Files:** [services-view.tsx](file:///d:/Running%20Works/05.%20Personal%20Projects/CNIT%20Official%20Website/cnit-webapp/components/billing/services-view.tsx), [services-list.tsx](file:///d:/Running%20Works/05.%20Personal%20Projects/CNIT%20Official%20Website/cnit-webapp/components/billing/services-list.tsx), [licenses-view.tsx](file:///d:/Running%20Works/05.%20Personal%20Projects/CNIT%20Official%20Website/cnit-webapp/components/billing/licenses-view.tsx), [licenses-list.tsx](file:///d:/Running%20Works/05.%20Personal%20Projects/CNIT%20Official%20Website/cnit-webapp/components/billing/licenses-list.tsx)
- **Harmonization Applied:**
  - Standardized all 8 KPI cards to v1's `p-5 flex items-start justify-between` layout with `h-9 w-9 rounded-lg border` semantic icon badges.
  - Added unified `CardHeader` bars (`Billing Services ({count})` & `Software Licenses ({count})`), uppercase `text-[10px]` table headers (`bg-muted/30`), row hover transitions, and `rounded-2xl` Integration Guide dialog styling.

---

## 3. Modified Files Inventory (16 UI-Only Files)

| File | Lines | Module |
| :--- | ---: | :--- |
| [clients-view.tsx](file:///d:/Running%20Works/05.%20Personal%20Projects/CNIT%20Official%20Website/cnit-webapp/components/clients/clients-view.tsx) | 404 | Clients |
| [client-list.tsx](file:///d:/Running%20Works/05.%20Personal%20Projects/CNIT%20Official%20Website/cnit-webapp/components/clients/client-list.tsx) | 337 | Clients |
| [client-detail-dialog.tsx](file:///d:/Running%20Works/05.%20Personal%20Projects/CNIT%20Official%20Website/cnit-webapp/components/clients/client-detail-dialog.tsx) | 383 | Clients |
| [invoices-view.tsx](file:///d:/Running%20Works/05.%20Personal%20Projects/CNIT%20Official%20Website/cnit-webapp/components/invoices/invoices-view.tsx) | 376 | Invoices |
| [invoices-list.tsx](file:///d:/Running%20Works/05.%20Personal%20Projects/CNIT%20Official%20Website/cnit-webapp/components/invoices/invoices-list.tsx) | 309 | Invoices |
| [pending-payments-panel.tsx](file:///d:/Running%20Works/05.%20Personal%20Projects/CNIT%20Official%20Website/cnit-webapp/components/invoices/pending-payments-panel.tsx) | 500 | Invoices |
| [transactions-view.tsx](file:///d:/Running%20Works/05.%20Personal%20Projects/CNIT%20Official%20Website/cnit-webapp/components/finance/transactions-view.tsx) | 654 | Transactions |
| [reports-view.tsx](file:///d:/Running%20Works/05.%20Personal%20Projects/CNIT%20Official%20Website/cnit-webapp/components/finance/reports-view.tsx) | 571 | Financial Reports |
| [quotes-view.tsx](file:///d:/Running%20Works/05.%20Personal%20Projects/CNIT%20Official%20Website/cnit-webapp/components/finance/quotes-view.tsx) | 740 | Quotations |
| [leads-view.tsx](file:///d:/Running%20Works/05.%20Personal%20Projects/CNIT%20Official%20Website/cnit-webapp/components/crm/leads-view.tsx) | 398 | Leads Pipeline |
| [lead-detail-dialog.tsx](file:///d:/Running%20Works/05.%20Personal%20Projects/CNIT%20Official%20Website/cnit-webapp/components/crm/lead-detail-dialog.tsx) | 323 | Leads Pipeline |
| [agreements-view.tsx](file:///d:/Running%20Works/05.%20Personal%20Projects/CNIT%20Official%20Website/cnit-webapp/components/crm/agreements-view.tsx) | 508 | Agreements |
| [services-view.tsx](file:///d:/Running%20Works/05.%20Personal%20Projects/CNIT%20Official%20Website/cnit-webapp/components/billing/services-view.tsx) | 331 | Billing Services |
| [services-list.tsx](file:///d:/Running%20Works/05.%20Personal%20Projects/CNIT%20Official%20Website/cnit-webapp/components/billing/services-list.tsx) | 278 | Billing Services |
| [licenses-view.tsx](file:///d:/Running%20Works/05.%20Personal%20Projects/CNIT%20Official%20Website/cnit-webapp/components/billing/licenses-view.tsx) | 381 | Software Licenses |
| [licenses-list.tsx](file:///d:/Running%20Works/05.%20Personal%20Projects/CNIT%20Official%20Website/cnit-webapp/components/billing/licenses-list.tsx) | 310 | Software Licenses |

---

## 4. Verification Results

| Check | Command / Scope | Result |
| :--- | :--- | :--- |
| Next Route Types | `npx next typegen` (clean `.next`) | **PASS** (`TYPEGEN_EXIT=0`) |
| TypeScript Strict Check | `npx tsc --noEmit` | **PASS** (`TSC_EXIT=0`) |
| Explicit `any` Scan | All 16 modified UI files | **0 hits** |
| Native Date/Time/Month Scan | All 16 modified UI files | **0 hits** |
| Raw HTML `<input>`/`<textarea>`/`<table>` | All 16 modified UI files (case-sensitive) | **0 hits** |
| Browser `confirm()` Scan | All 16 modified UI files | **0 hits** |
| Legacy Supabase Imports | All 16 modified UI files | **0 hits** |
| Backend Isolation Audit | `prisma/`, `lib/`, `app/actions/`, `app/api/` | **0 files modified** |
