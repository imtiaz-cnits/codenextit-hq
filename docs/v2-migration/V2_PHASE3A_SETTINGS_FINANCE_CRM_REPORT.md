# CodeNext IT HQ v2 — Phase 3A Migration Report (Settings, Finance & CRM)

**Branch:** `v2-prisma-mysql`  
**Stack:** Next.js `16.2.4` (App Router RSC) · Prisma `6.19.3` (MySQL `cnit_hq_v2`) · Better Auth `1.7.30` · Recharts · `@dnd-kit/core` · TypeScript Strict Mode  
**Date:** 2026-12-19  
**Verification Status:** `npx next typegen` + `npx tsc --noEmit` — **0 TypeScript Errors (`TSC_EXIT=0`)**

---

## 1. Executive Summary

Phase 3A migrated **6 core operational modules** completely off legacy Supabase / mock store onto **thin React Server Components**, **Zod-validated Next.js Server Actions (`app/actions/`)**, and **modular `shadcn/ui` components** backed by live Laragon MySQL (`cnit_hq_v2`):

1. **Settings & RBAC Control Center (`/settings`):** Profile editing + avatar upload (`/api/files/upload`), Better Auth password change (`verifyPassword` + `hashPassword`), Staff & Client Portal user provisioning (`createUserAccount`), role & active-status management (with self-demotion/self-deactivation guards and immediate session revocation), per-user module grant/revoke/reset overrides (`userId_moduleKey`), custom role management, atomic `prisma.$transaction()` role-permission updates, Workspace & Branding logo/PDF configuration, and masked/rotatable Inbound Ticket Webhook settings.
2. **Transactions Ledger (`/finance/transactions`):** Full Prisma CRUD for `INCOME`, `EXPENSE`, `INVESTMENT`, and `FOUNDER_REPAYMENT` entries, dynamic category creation (`+ Create New Category...`), `<FlatDatePicker>` date-range filtering, and **100% dynamic Founder Equity** grouped by `founderUserId` from real `User` records (zero hardcoded `"Ismail"` / `"Imtiaz"` names).
3. **Financial Reports (`/finance/reports`):** Concurrent `Promise.all()` Prisma analytics replacing legacy Supabase views/RPCs (`view_monthly_pnl`, `view_client_dues`, `view_founder_equity`, `get_expense_breakdown`) with Recharts `BarChart` (12-month P&L), `PieChart` (date-range expense mix), Client Outstanding Dues, and Dynamic Founder Equity tables + mobile cards.
4. **Quotations (`/finance/quotes`):** Replaced the broken legacy `useMock()` page with real Prisma `Quote` + `QuoteItem` CRUD, sequential `QT-YYYY-XXXX` numbering, live itemized totals, branded PDF download (`lib/pdf/quote.ts`), and **atomic 1-click Convert to Invoice** (`convertQuoteToInvoice`).
5. **CRM Leads Pipeline (`/leads`):** Preserved `@dnd-kit/core` drag-and-drop Kanban on desktop with **fixed per-currency column totals** (separating BDT and USD), added mobile stage selector & stacked cards, and implemented **atomic Convert to Client** (`convertLeadToClient`) + `<AlertDialog>` confirmations.
6. **CRM Client Agreements (`/crm/agreements`):** Migrated contract tracking, setup/advance/maintenance terms, custom milestone installments with `<FlatDatePicker>`, and 1-click installment paid/pending toggling directly inside the compact detail modal.

---

## 2. File Inventory & Line Counts (29 Files)

### A. Server Actions (`app/actions/`) — 6 Files

| File | Lines | Scope & Key Exports |
| :--- | ---: | :--- |
| [`app/actions/settings.ts`](file:///d:/Running%20Works/05.%20Personal%20Projects/CNIT%20Official%20Website/cnit-webapp/app/actions/settings.ts) | 869 | `getMyProfile`, `updateMyProfile`, `changeMyPassword`, `listUsersAndRoles`, `createUserAccount`, `updateUserRolesAndStatus`, `toggleUserPermissionOverride`, `resetUserPermissionOverride`, `createCustomRole`, `deleteCustomRole`, `updateRolePermissions`, `getWorkspaceAdminSettings`, `updateWorkspaceSettings`, `toggleTicketWebhook`, `revealTicketWebhookSecret`, `rotateTicketWebhookSecret` |
| [`app/actions/transactions.ts`](file:///d:/Running%20Works/05.%20Personal%20Projects/CNIT%20Official%20Website/cnit-webapp/app/actions/transactions.ts) | 347 | `listTransactions` (with summary KPIs + dynamic founder equity), `createTransaction`, `updateTransaction`, `deleteTransaction` |
| [`app/actions/reports.ts`](file:///d:/Running%20Works/05.%20Personal%20Projects/CNIT%20Official%20Website/cnit-webapp/app/actions/reports.ts) | 273 | `getFinancialReport` (4 concurrent Prisma queries for 12-month P&L, category expenses, client dues, founder equity) |
| [`app/actions/quotes.ts`](file:///d:/Running%20Works/05.%20Personal%20Projects/CNIT%20Official%20Website/cnit-webapp/app/actions/quotes.ts) | 480 | `listQuotes`, `createQuote` (`QT-YYYY-XXXX`), `updateQuote`, `updateQuoteStatus`, `deleteQuote`, atomic `convertQuoteToInvoice` |
| [`app/actions/leads.ts`](file:///d:/Running%20Works/05.%20Personal%20Projects/CNIT%20Official%20Website/cnit-webapp/app/actions/leads.ts) | 249 | `listLeads`, `createLead`, `updateLead`, `updateLeadStage`, `deleteLead`, atomic `convertLeadToClient` |
| [`app/actions/agreements.ts`](file:///d:/Running%20Works/05.%20Personal%20Projects/CNIT%20Official%20Website/cnit-webapp/app/actions/agreements.ts) | 270 | `listAgreements`, `createAgreement`, `updateAgreement`, `toggleAgreementInstallmentStatus`, `deleteAgreement` |

### B. Thin React Server Component Pages (`app/(staff)/`) — 6 Files (All `< 70` Lines)

| File | Lines | Guard & Data Loading |
| :--- | ---: | :--- |
| [`app/(staff)/settings/page.tsx`](file:///d:/Running%20Works/05.%20Personal%20Projects/CNIT%20Official%20Website/cnit-webapp/app/(staff)/settings/page.tsx) | 54 | `requireStaff()` + conditional admin `Promise.all()` |
| [`app/(staff)/finance/transactions/page.tsx`](file:///d:/Running%20Works/05.%20Personal%20Projects/CNIT%20Official%20Website/cnit-webapp/app/(staff)/finance/transactions/page.tsx) | 69 | `requireModule("finance_transactions")` + 5-way `Promise.all()` |
| [`app/(staff)/finance/reports/page.tsx`](file:///d:/Running%20Works/05.%20Personal%20Projects/CNIT%20Official%20Website/cnit-webapp/app/(staff)/finance/reports/page.tsx) | 41 | `requireModule("finance_reports")` + `getFinancialReport()` |
| [`app/(staff)/finance/quotes/page.tsx`](file:///d:/Running%20Works/05.%20Personal%20Projects/CNIT%20Official%20Website/cnit-webapp/app/(staff)/finance/quotes/page.tsx) | 39 | `requireModule("finance_quotes")` + 3-way `Promise.all()` |
| [`app/(staff)/leads/page.tsx`](file:///d:/Running%20Works/05.%20Personal%20Projects/CNIT%20Official%20Website/cnit-webapp/app/(staff)/leads/page.tsx) | 20 | `requireModule("leads_pipeline")` + `listLeads()` |
| [`app/(staff)/crm/agreements/page.tsx`](file:///d:/Running%20Works/05.%20Personal%20Projects/CNIT%20Official%20Website/cnit-webapp/app/(staff)/crm/agreements/page.tsx) | 39 | `requireModule("agreements")` + 3-way `Promise.all()` |

### C. Modular Client UI Components — 17 Files

| File | Lines | Purpose |
| :--- | ---: | :--- |
| [`components/settings/settings-view.tsx`](file:///d:/Running%20Works/05.%20Personal%20Projects/CNIT%20Official%20Website/cnit-webapp/components/settings/settings-view.tsx) | 119 | Dynamic responsive `TabsList` shell (`Profile`, `Access Control`, `Workspace & Branding`, `Webhooks`) |
| [`components/settings/profile-tab.tsx`](file:///d:/Running%20Works/05.%20Personal%20Projects/CNIT%20Official%20Website/cnit-webapp/components/settings/profile-tab.tsx) | 347 | Profile form, v2 `AVATAR` upload, and Better Auth password update |
| [`components/settings/access-control-tab.tsx`](file:///d:/Running%20Works/05.%20Personal%20Projects/CNIT%20Official%20Website/cnit-webapp/components/settings/access-control-tab.tsx) | 334 | Users directory (desktop table + mobile cards) & Roles Matrix sub-tabs |
| [`components/settings/user-access-modals.tsx`](file:///d:/Running%20Works/05.%20Personal%20Projects/CNIT%20Official%20Website/cnit-webapp/components/settings/user-access-modals.tsx) | 548 | `CreateUserSheet`, `ManageUserDialog`, `UserPermissionsDialog` (grant/revoke/reset overrides) |
| [`components/settings/roles-matrix-panel.tsx`](file:///d:/Running%20Works/05.%20Personal%20Projects/CNIT%20Official%20Website/cnit-webapp/components/settings/roles-matrix-panel.tsx) | 335 | Custom role creation/deletion + atomic 23-module RBAC matrix editor |
| [`components/settings/workspace-branding-tab.tsx`](file:///d:/Running%20Works/05.%20Personal%20Projects/CNIT%20Official%20Website/cnit-webapp/components/settings/workspace-branding-tab.tsx) | 491 | Branding logo upload (`BRANDING`), PDF colors/copy, currency, VAT, timezone, office hours |
| [`components/settings/webhooks-tab.tsx`](file:///d:/Running%20Works/05.%20Personal%20Projects/CNIT%20Official%20Website/cnit-webapp/components/settings/webhooks-tab.tsx) | 255 | Inbound ticket webhook toggle, masked/revealable secret, `<AlertDialog>` rotation |
| [`components/finance/transactions-view.tsx`](file:///d:/Running%20Works/05.%20Personal%20Projects/CNIT%20Official%20Website/cnit-webapp/components/finance/transactions-view.tsx) | 623 | KPIs, dynamic Founder Equity cards, filter toolbar, desktop table + mobile cards |
| [`components/finance/transaction-form-sheet.tsx`](file:///d:/Running%20Works/05.%20Personal%20Projects/CNIT%20Official%20Website/cnit-webapp/components/finance/transaction-form-sheet.tsx) | 426 | Fixed-header/footer Add/Edit `<Sheet>` with `+ Create New Category...` & dynamic founder picker |
| [`components/finance/reports-view.tsx`](file:///d:/Running%20Works/05.%20Personal%20Projects/CNIT%20Official%20Website/cnit-webapp/components/finance/reports-view.tsx) | 521 | `<FlatDatePicker>` range filter, Recharts P&L `BarChart` + `PieChart`, tabbed Dues/Expenses/Equity |
| [`components/finance/quotes-view.tsx`](file:///d:/Running%20Works/05.%20Personal%20Projects/CNIT%20Official%20Website/cnit-webapp/components/finance/quotes-view.tsx) | 580 | Quotations KPIs, filter tabs, inline status switcher, PDF export, 1-click Convert to Invoice |
| [`components/finance/quote-form-sheet.tsx`](file:///d:/Running%20Works/05.%20Personal%20Projects/CNIT%20Official%20Website/cnit-webapp/components/finance/quote-form-sheet.tsx) | 433 | Fixed-header/footer Create/Edit Quote `<Sheet>` with dynamic line items & live tax totals |
| [`components/crm/leads-view.tsx`](file:///d:/Running%20Works/05.%20Personal%20Projects/CNIT%20Official%20Website/cnit-webapp/components/crm/leads-view.tsx) | 394 | `@dnd-kit/core` Kanban (mixed-currency totals fixed) + responsive mobile stage list |
| [`components/crm/lead-form-sheet.tsx`](file:///d:/Running%20Works/05.%20Personal%20Projects/CNIT%20Official%20Website/cnit-webapp/components/crm/lead-form-sheet.tsx) | 242 | Fixed-header/footer New Lead `<Sheet>` |
| [`components/crm/lead-detail-dialog.tsx`](file:///d:/Running%20Works/05.%20Personal%20Projects/CNIT%20Official%20Website/cnit-webapp/components/crm/lead-detail-dialog.tsx) | 323 | Compact Lead modal with Edit, Convert to Client `<AlertDialog>`, and Delete `<AlertDialog>` |
| [`components/crm/agreements-view.tsx`](file:///d:/Running%20Works/05.%20Personal%20Projects/CNIT%20Official%20Website/cnit-webapp/components/crm/agreements-view.tsx) | 490 | Filter tabs, interactive agreement cards, detail modal with 1-click installment toggle & delete confirmation |
| [`components/crm/agreement-form-sheet.tsx`](file:///d:/Running%20Works/05.%20Personal%20Projects/CNIT%20Official%20Website/cnit-webapp/components/crm/agreement-form-sheet.tsx) | 422 | Fixed-header/footer Agreement `<Sheet>` with `<FlatDatePicker>` and custom installment builder |

---

## 3. Verification & Compliance Summary

| Verification Check | Scope | Result |
| :--- | :--- | :--- |
| **Route Type Generation & Compile** | `npx next typegen` + `npx tsc --noEmit` | **PASS** — `0` errors (`TSC_EXIT=0`) |
| **Explicit `any` Audit** | All 29 Phase 3A files | **PASS** — `0` matches |
| **Native `<input type="date">` Audit** | All 29 Phase 3A files | **PASS** — `0` matches (100% `<FlatDatePicker>`) |
| **Raw HTML `<input>`/`<textarea>`/`<table>`** | Case-sensitive scan across all 29 files | **PASS** — `0` matches (100% `shadcn/ui`) |
| **Browser `confirm()` Audit** | All 29 Phase 3A files | **PASS** — `0` matches (100% `<AlertDialog>`) |
| **Supabase Import Audit** | All 29 Phase 3A files | **PASS** — `0` matches |
| **Hardcoded Founder Names Audit** | All finance actions & UI files | **PASS** — `0` matches (`founderUserId` dynamic) |
| **Form Field Placeholder Audit** | All visible `<Input>` & `<Textarea>` in Phase 3A UI | **PASS** — `0` missing placeholders |
| **Thin RSC Boundary Audit** | All 6 migrated `page.tsx` routes | **PASS** — 20–69 lines each (`< 120` limit) |

---

## 4. Ready to Test Locally

With `npm run dev` running against Laragon MySQL (`cnit_hq_v2`), you can immediately verify your imported live records across all 6 newly migrated Phase 3A routes:
- `/settings` — Manage all 13 migrated users, custom roles, per-user module overrides, branding, and ticket webhook.
- `/finance/transactions` — Inspect all 34 imported ledger entries and dynamic founder equity cards.
- `/finance/reports` — View 12-month P&L bar chart, date-range expense mix, client dues, and founder equity.
- `/finance/quotes` — Create itemized quotations, export PDFs, and test 1-click Convert to Invoice.
- `/leads` — Drag-and-drop leads across stages and test atomic Convert to Client.
- `/crm/agreements` — View/create agreements and toggle custom milestone installment statuses.

**Next Suggested Step:** Proceed to **Phase 3B (HR: Team, Attendance, Leave, Payroll)** or **Phase 3C (Domains, Reminders, Generator Logs, Vault)**.
