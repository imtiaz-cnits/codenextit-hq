# CodeNext IT HQ v2 — Hardening Sprint Part 1 Report (6 P0 Blockers + BDT-Only)

- **Date:** 2026-12-29
- **Branch / Base Commit:** `v2-prisma-mysql` @ `ebe21ef`
- **Source Audit:** [V2_FULL_CODE_LOGIC_AUDIT_REPORT.md](file:///d:/Running%20Works/05.%20Personal%20Projects/CNIT%20Official%20Website/cnit-webapp/V2_FULL_CODE_LOGIC_AUDIT_REPORT.md)
- **Database:** Laragon MySQL `cnit_hq_v2` (`127.0.0.1:3306`) — **strictly additive / zero data loss**
- **UI Safety:** `/login` and `components/auth/*` were **not touched** (`LOGIN_TOUCHED=0`)

---

## 1. Summary of All 6 P0 Fixes

### P0-1 — Double `INCOME` Ledger Entry Race
- **Schema (`prisma/schema.prisma`):** Added `@@unique([paymentId, type])` to `Transaction`. Verified **0 duplicate `(paymentId, type)` rows** in `cnit_hq_v2` and applied `CREATE UNIQUE INDEX transactions_paymentId_type_key ON transactions(paymentId, type)` safely.
- **Atomic Claim (`lib/billing/payment-settlement.ts`):** Extracted `settlePaymentInTx()` and enforced conditional compare-and-swap claim via `tx.payment.updateMany({ where: { id: paymentId, verificationStatus: "PENDING" }, data: { verificationStatus: "VERIFIED", ... } })`. Concurrent callers abort cleanly or return `alreadySettled: true` without posting a second `INCOME` row or firing duplicate license unlock webhooks. Added `P2002` catch fallback around `tx.transaction.create`.
- **Bonus P1 Atomic Cleanup (`app/actions/payments.ts`):**
  - `recordAdminPayment()` now creates the payment and calls `settlePaymentInTx()` inside a single `prisma.$transaction()` (no orphaned `PENDING` manual payments).
  - `rejectClientPayment()` now claims atomically with `where: { id, verificationStatus: "PENDING" }`.

### P0-2 — Standardize HQ to `BDT` (`৳`) Only (Zero `USD` Mixing)
- **Server Aggregations & KPIs locked strictly to `currency: "BDT"`:**
  - Dashboard (`app/(staff)/dashboard/page.tsx`, `dashboard-view.tsx`) — removed `paidInvoicesUsd` query and `"Monthly Revenue (USD)"` card (yielding a clean 4-card top KPI row); added `currency: "BDT"` filters to `openInvoicesAgg`, `overdueInvoicesCount`, and `pendingPaymentsAgg`; normalized `status: { not: "archived" }` casing.
  - Clients (`app/actions/clients.ts`, `components/clients/clients-view.tsx`) — `invoice.groupBy`, `invoice.aggregate`, and `payment.count` filtered strictly to `currency: "BDT"`; removed `totalLtvUsd`.
  - Billing Services (`components/billing/services-view.tsx`) — `normalizeMonthlyValue()` counts `BDT` services only.
  - Client Portal (`components/portal/portal-invoices-view.tsx`) — KPIs filtered strictly to `currency === "BDT"` (`primaryCurrency: "BDT"`).
  - Transactions (`app/actions/transactions.ts`, `app/(staff)/finance/transactions/page.tsx`, `components/finance/transactions-view.tsx`) — KPI summary and dynamic `founderUserId` equity filtered strictly to `currency: "BDT"`; removed `incomeUSD`, `expenseUSD`, `netUSD`.
  - Financial Reports (`app/actions/reports.ts`, `app/(staff)/finance/reports/page.tsx`, `components/finance/reports-view.tsx`) — all 4 report queries (`pnlTransactions`, `rangeExpenses`, `activeInvoices`, `equityTransactions`) filtered strictly to `currency: "BDT"`; removed `totalClientDuesUSD` and `rangeExpenseTotalUSD`.
  - Invoices (`components/invoices/invoices-view.tsx`) — KPI rollup filtered strictly to `currency === "BDT"`; removed USD sub-captions.
- **Currency Selectors Locked to `BDT (৳)` (Zero `SelectItem value="USD"` in billing/finance/CRM/HR/settings):**
  - Updated `client-form-sheet.tsx`, `service-form-sheet.tsx`, `invoice-form-sheet.tsx`, `quote-form-sheet.tsx`, `transaction-form-sheet.tsx`, `project-form-sheet.tsx`, `employee-form-sheet.tsx`, and `workspace-branding-tab.tsx`.
  - Legacy non-`BDT` rows in `clients` (1) and `transactions` (2) show a read-only `"Legacy — preserved"` label on edit and omit `currency` from update payloads so historical records are **never silently mutated**.
- **Scope Note (Left Intentionally Untouched):** `components/ops/domain-form-sheet.tsx`, `domains-view.tsx`, and `reminder-form-sheet.tsx` retain `USD` selectors because all **6** existing `client_domains` rows are international `USD` registrar renewals.

### P0-3 — Strict `BDT` & Currency-Match Guards
- **`app/actions/invoices.ts`:** Enforced `BDT` on `createManualInvoiceSchema` and `updateInvoiceSchema`; inside `updateInvoice()`, checked `existing.currency` and `tx.payment.count({ where: { invoiceId } })` and rejected currency changes when `paidAmount > 0` or any payment row exists.
- **`app/actions/quotes.ts`, `clients.ts`, `billing-services.ts`, `transactions.ts`, `projects.ts`, `settings.ts`:** Enforced `BDT` validation on create/update schemas (optional on updates where legacy rows must remain editable). `convertQuoteToInvoice()` rejects non-`BDT` quotations.
- **`lib/billing/payment-settlement.ts`, `app/actions/payments.ts`, `app/api/webhooks/payments/[provider]/route.ts`:** Added `assertValidBdtPayment()` asserting `invoiceCurrency === "BDT"`, `paymentCurrency === "BDT"`, and exact currency match before settling or accepting payments/proofs/webhooks.

### P0-4 — Overpayment & `PAID`/`VOID` Guards
- **`lib/billing/payment-settlement.ts`:** Rejects settlement with `PaymentValidationError` when `invoice.status` is `PAID` or `VOID`, or when `verifiedPaid + amount > totalAmount + 0.01`.
- **`app/actions/payments.ts`:** Both `recordAdminPayment()` and `submitClientPaymentProof()` enforce `assertValidBdtPayment()` using authoritative `tx.payment.aggregate` (`VERIFIED`) totals. Also tightened `proofFile.uploadedById !== ctx.userId` (no longer skips `null`).
- **`app/api/webhooks/payments/[provider]/route.ts`:** Accepts optional `currency` (rejects non-`BDT` with `400`), returns `409` on `REJECTED` `gatewayRef` replay (both initial and raced `P2002` path), returns `409` for `PAID`/`VOID`/currency-mismatch/overpayment, and maps `PaymentValidationError` cleanly to HTTP `409`.

### P0-5 — Per-Project Access Control (ACL)
- **New Helper (`lib/projects/access.ts`):**
  - `getProjectMemberTokens(userId)` resolves normalized `user.id`, `user.name`, `user.email`, `employee.id`, and `employee.fullName` (matching the existing `teamMembers` format in `project-form-sheet.tsx`, which stores `member.name`).
  - `canAccessProject(ctx, projectId)` requires active staff + `projects` module (or `super_admin`), grants admins access to existing projects, and requires non-admin staff to match `project.teamMembers`.
  - `filterAccessibleProjects(ctx, projects)` filters project lists for non-admin staff.
- **`app/actions/projects.ts`:**
  - `listProjects()` filters projects and Hub counts strictly to accessible project IDs.
  - `createProject()` auto-includes a non-admin creator's `name` in `teamMembers` so they retain access.
  - `updateProject()` and `updateProjectStatus()` enforce `canAccessProject()`.
  - `deleteProject()` restricted strictly to `isAdmin`.
- **`app/actions/project-hub.ts`:**
  - Enforced `canAccessProject()` across every action (`getProjectHubWorkspace`, `sendProjectMessage`, `editProjectMessage`, `deleteProjectMessage`, `toggleMessageReaction`, `forwardProjectMessage` on **both** source & target, `createDailyTask`, `updateDailyTaskStatus`, `deleteDailyTask`, `sendTaskStatusReply`, `syncProjectHubState`).
  - Filtered `forwardTargets` and `listQuickChatProjects()` (plus unread queries) with `filterAccessibleProjects()`.
  - Verified `replyToId` belongs to `projectId` in `sendProjectMessage()` and `sendTaskStatusReply()`.

### P0-6 — Project Hub Attachment `PROJECT_ATTACHMENT` Scope
- **Schema (`prisma/schema.prisma`):** Added `PROJECT_ATTACHMENT` to `enum FileScope` and applied `ALTER TABLE stored_files MODIFY scope ENUM(..., 'PROJECT_ATTACHMENT', ...) NOT NULL DEFAULT 'GENERAL'` cleanly in `cnit_hq_v2`.
- **Upload Route (`app/api/files/upload/route.ts`):** Added `PROJECT_ATTACHMENT` to `VALID_SCOPES`, `EXTENDED_DOCUMENT_MIMES`, and `canUploadForScope` (`projects` module). Requires `entityId` (project UUID) and enforces `canAccessProject()` (`400` if missing, `403` if unauthorized).
- **Download Route (`app/api/files/[id]/route.ts`):** Enforced `projects` module + `canAccessProject()` for `PROJECT_ATTACHMENT`. Also guarded legacy `GENERAL` rows linked to `project_message_attachments` or whose `entityId` matches a `Project`, closing the bypass for all **4** existing legacy `GENERAL` project uploads without modifying DB rows.
- **Hub Validation (`app/actions/project-hub.ts`):** `sendProjectMessage()` and `sendTaskStatusReply()` verify every `attachments[].fileId` exists in `stored_files` with `scope === "PROJECT_ATTACHMENT"` and `entityId === projectId`.
- **Hub UI (`components/delivery/hub/hub-chat-panel.tsx`, `hub-tasks-panel.tsx`):** Updated all 3 upload calls from `scope: "GENERAL"` to `scope: "PROJECT_ATTACHMENT"`.

---

## 2. Historical Non-`BDT` (`USD`) Rows Preserved in Laragon `cnit_hq_v2`

Zero historical rows were deleted or converted. Exact counts observed before editing:

| Table.Column | Currency | Row Count | Handling |
| :--- | :--- | ---: | :--- |
| `client_domains.currency` | **`USD`** | **6** | Preserved untouched (international registrar renewals; Ops UI keeps USD) |
| `clients.currency` | `BDT` / **`USD`** | 6 / **1** | Preserved untouched (form marks legacy USD read-only; KPIs filter `BDT`) |
| `transactions.currency` | `BDT` / **`USD`** | 32 / **2** | Preserved untouched (form marks legacy USD read-only; KPIs & equity filter `BDT`) |
| `invoices.currency` | `BDT` | 4 | All BDT (`ANSINV-001`, `MACSINV-001`, `INV-2026-8163`, `INV-2026-8164`) |
| `employees.currency` | `BDT` | 6 | All BDT |
| `generator_maintenance_logs.currency` | `BDT` | 2 | All BDT |
| `generator_refueling_logs.currency` | `BDT` | 19 | All BDT |
| `projects.currency` | `BDT` | 3 | All BDT (`teamMembers = NULL` on all 3 — visible to admins only until assigned) |
| `recurring_reminders.currency` | `BDT` | 3 | All BDT |
| `workspace_settings.currencyCode` | `BDT` | 1 | All BDT |

### Existing `GENERAL` Project Attachments (Protected Without Mutation)
All **4** existing `GENERAL` rows in `stored_files` have `entityId = '9e1131dd-a247-4397-b7ab-e294c87f6702'` (`Test` project), and `/api/files/[id]` now enforces `projects` module + `canAccessProject()` on them dynamically:
- `5a2c0d0b-4305-4109-8fdb-3479d028569b` (linked in `project_message_attachments`)
- `6440430b-2c84-487f-97ec-0633c822c8be` (linked in `project_message_attachments`)
- `d0af386d-c254-4013-a392-8e87ad5ecbc8` (linked in `project_message_attachments`)
- `608afb28-fd4e-47d5-aae8-1b843cdc597b` (project `entityId` match)

---

## 3. Files Created & Modified (36 Total)

- **Created (1):** `lib/projects/access.ts`
- **Schema (1):** `prisma/schema.prisma`
- **Billing, API & Server Actions (15):**
  - `lib/billing/payment-settlement.ts`
  - `app/actions/payments.ts`, `app/actions/invoices.ts`, `app/actions/quotes.ts`
  - `app/actions/clients.ts`, `app/actions/billing-services.ts`, `app/actions/transactions.ts`
  - `app/actions/reports.ts`, `app/actions/settings.ts`, `app/actions/projects.ts`, `app/actions/project-hub.ts`
  - `app/api/webhooks/payments/[provider]/route.ts`, `app/api/files/upload/route.ts`, `app/api/files/[id]/route.ts`
- **RSC Pages & Views (19):**
  - `app/(staff)/dashboard/page.tsx`, `app/(staff)/dashboard/dashboard-view.tsx`
  - `app/(staff)/finance/reports/page.tsx`, `app/(staff)/finance/transactions/page.tsx`
  - `components/clients/clients-view.tsx`, `components/clients/client-form-sheet.tsx`
  - `components/billing/services-view.tsx`, `components/billing/service-form-sheet.tsx`
  - `components/portal/portal-invoices-view.tsx`
  - `components/finance/transactions-view.tsx`, `components/finance/transaction-form-sheet.tsx`
  - `components/finance/reports-view.tsx`, `components/finance/quote-form-sheet.tsx`
  - `components/invoices/invoices-view.tsx`, `components/invoices/invoice-form-sheet.tsx`
  - `components/settings/workspace-branding-tab.tsx`
  - `components/delivery/project-form-sheet.tsx`, `components/hr/employee-form-sheet.tsx`
  - `components/delivery/hub/hub-chat-panel.tsx`, `components/delivery/hub/hub-tasks-panel.tsx`

---

## 4. Verification Results

| Check | Result | Notes |
| :--- | :--- | :--- |
| `npx prisma validate` | **EXIT 0** | Schema valid |
| Additive DB SQL via `prisma db execute` | **EXIT 0** | Applied `PROJECT_ATTACHMENT` enum + `transactions_paymentId_type_key` unique index (0 duplicates) |
| `npx prisma migrate diff` vs `cnit_hq_v2` | **DIFF_EXIT=0** | Only pre-existing `updatedAt DROP DEFAULT` diff on `project_daily_tasks` & `project_messages` remains |
| `node_modules/.prisma/client/index.d.ts` | **PASS** | `PRISMA_DTS_HAS_PROJECT_ATTACHMENT=True` *(see note below on DLL lock)* |
| `npx next typegen` | **EXIT 0** | `Types generated successfully` |
| `npx tsc --noEmit` | **EXIT 0** | Zero TypeScript errors (after fixing missing `const auth` in `deleteDailyTask` and RSC fallback objects in `reports/page.tsx` & `transactions/page.tsx`) |
| Static Compliance Scan | **PASS** | `ANY_HITS=0`, `NEW_LOWERCASE_RAW_HTML=0`, `CONFIRM_HITS=0`, `SUPA_HITS=0`, `NEW_USD_SELECT=0`, `LOGIN_TOUCHED=0` |

> **Operational Note (`EPERM` on `query_engine-windows.dll.node`):** The active `npm run dev` server (`next dev --turbo`, PIDs `3132`/`6004`/`26832`) locked the Windows Prisma query engine DLL during `prisma generate`. TypeScript types (`index.d.ts`) updated cleanly, and **before testing Project Hub uploads live in the browser**, please restart `npm run dev` once (stop → run `npx prisma generate` → `npm run dev`) so the in-memory Prisma client reloads the `PROJECT_ATTACHMENT` enum and `transactions_paymentId_type_key` metadata cleanly.

---

## 5. Open Decisions / Notes Before Part 2 (P1 Hardening)

1. **Support Tickets decision:** Confirm whether Part 2 should **restore the Staff `/tickets` UI** or **remove `/portal/tickets`** from the Client Portal.
2. **Existing Project Assignments:** All 3 projects currently have `teamMembers = NULL` — admins can access all 3; non-admin staff will see them only after being assigned in Project Settings.
3. **Remaining `USD` Selectors:** Only `domain-form-sheet.tsx`, `domains-view.tsx`, and `reminder-form-sheet.tsx` retain `USD` for the 6 international registrar domain renewals. Let us know if you also want those locked to `BDT`.
