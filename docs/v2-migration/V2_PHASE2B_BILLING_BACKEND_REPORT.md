# CodeNext IT HQ — v2 Phase 2B Unified Billing, Payments & Kill-Switch Backend Report

**Date:** December 19, 2026  
**Branch:** `v2-prisma-mysql` (building on Phase 1, Phase 2A, and Phase 2A.5)  
**Scope:** Unified Billing Engine, Dual-Verification Payment Settlement, Service-Level Software Kill-Switch API, Auto-Payment Webhook & Daily Billing Cron

---

## 1. Executive Summary

Phase 2B server-side backend implementation for **CodeNext IT HQ** v2 is complete and verified against the local Laragon MySQL database (`cnit_hq_v2`).

### Key Compliance & Verification Results
- **Type Check (`npx next typegen && npx tsc --noEmit`):** **Passed (0 errors)** across the entire codebase, including all unmigrated Phase 3 pages.
- **Zero `any` Types:** **0** explicit `any` occurrences across all **14** newly created Phase 2B files.
- **No `Prisma.Decimal` Leaks:** Every Server Action and API response serializes monetary fields cleanly to 2-decimal JS `number` values and dates to ISO strings.
- **Strict Atomicity & Idempotency:** All invoice generation (`idempotencyKey`), payment verification & ledger posting (`prisma.$transaction()`), gateway webhooks (`gatewayRef`), and billing reminders (`NotificationLog.idempotencyKey`) are idempotent.
- **Schema & Data Preservation:** `prisma/schema.prisma` was left untouched; all synthetic test rows used during Laragon MySQL verification were cleaned up automatically inside a `finally` block.

---

## 2. File Inventory (14 Created Files)

### 2.1 Core Billing, License & Notification Engines
| File | Responsibilities |
|---|---|
| `lib/billing/helpers.ts` | `toMoney()`, `serializeDecimal()`, `toPrismaDecimal()`, Asia/Dhaka date-only helpers (`getDhakaTodayIso`, `parseIsoDateOnly`, `diffCalendarDays`), month-end-safe `addBillingCycle()`, sequential `generateNextInvoiceNumber()` (`INV-YYYY-XXXX`), `generateLicenseKey()` (`CNIT-<8HEX>-<32hex>` + SHA-256 hash), `hmacSha256Hex()`, `timingSafeStringEqual()`, `validateWebhookUrl()` |
| `lib/billing/license-engine.ts` | Strictly service-scoped `evaluateServiceLicenseState(serviceId, db?)` (`ACTIVE` → `WARNING` → `GRACE` → `SUSPENDED` respecting `autoSuspendEnabled` and `manualOverrideUntil`) and non-blocking signed `triggerLicenseUnlockWebhook()` (5s `AbortController` timeout, `X-CNIT-Signature: sha256=...`) |
| `lib/billing/invoice-engine.ts` | Idempotent `createInvoiceFromService()` (`idempotencyKey = sub_{serviceId}_{yyyy_mm_dd}`, advances `nextBillingDate`) and `createInvoiceFromInstallment()` (`idempotencyKey = inst_{installmentId}`, sets installment `INVOICED`) |
| `lib/billing/payment-settlement.ts` | Atomic `settleVerifiedPayment(paymentId, verifierUserId)` inside `prisma.$transaction()`: marks `VERIFIED`, recalculates `Invoice.paidAmount` & `PAID`/`PARTIAL`, marks linked `ProjectInstallment` as `PAID`, posts a single `INCOME` entry in `Transaction`, re-evaluates service license, and fires post-commit unlock webhook when transitioning out of `SUSPENDED`/`GRACE` |
| `lib/notifications/dispatcher.ts` | Pluggable, idempotent `sendBillingNotification()` checked against `NotificationLog.idempotencyKey`, supporting `IN_APP` (including `"ADMINS"` broadcast) plus env-driven `SMS`, `EMAIL`, and `WHATSAPP` adapters with `SENT`/`FAILED`/`SKIPPED` logging |

### 2.2 Typed Next.js Server Actions (`app/actions/`)
All Server Actions validate inputs with Zod, enforce server-side RBAC from `lib/rbac.ts`, return `{ ok: true, data } | { ok: false, error: string }`, and call `revalidatePath()` on mutations.

| File | RBAC Guard | Exported Actions |
|---|---|---|
| `app/actions/_result.ts` | Internal helper | `ActionResult<T>`, `ok()`, `fail()`, `formatZodError()`, `handleActionError()` |
| `app/actions/clients.ts` | `requireModule("clients")` | `listClients`, `getClientById` (concurrent `Promise.all`), `createClient`, `updateClient`, `archiveClient` |
| `app/actions/billing-services.ts` | `requireModule("billing_services")` | `listClientServices`, `createClientService` (with optional atomic `ProjectInstallment[]`), `updateClientService`, `addProjectInstallment`, `generateInstallmentInvoiceNow`, `generateServiceInvoiceNow` |
| `app/actions/invoices.ts` | `requireModule("finance_invoices")` / `requireClientPortal()` | `listInvoices`, `getInvoiceDetail`, `createManualInvoice`, `updateInvoiceStatus` (`DRAFT → SENT`, `VOID`), `listClientPortalInvoices` (strictly scoped to `session.user.clientId`, excludes `DRAFT`) |
| `app/actions/payments.ts` | Finance/Admin / `requireClientPortal()` | `recordAdminPayment`, `submitClientPaymentProof` (validates invoice ownership + `StoredFile.scope === "PAYMENT_PROOF"` ownership + triggers admin in-app alert), `approveClientPayment`, `rejectClientPayment`, `listPendingPayments` |
| `app/actions/licenses.ts` | `requireModule("billing_licenses")` | `listSoftwareInstances`, `createSoftwareInstance` (returns plaintext `rawKey` once), `rotateLicenseKey` (returns new `rawKey` once), `extendGraceOverride`, `updateLicenseSettings`, `syncInstanceLicenseNow` |

### 2.3 External APIs & Daily Automation Cron (`app/api/`)
| Route | Auth & Security | Behavior |
|---|---|---|
| `GET /api/v1/license/status` (`app/api/v1/license/status/route.ts`) | `Authorization: Bearer <key>` or `X-License-Key` hashed via SHA-256 against `licenseKeyHash` (`401` on invalid) | Service-level live license evaluation, optional `X-App-Domain` mismatch warning, non-blocking `lastPingAt` / `lastPingIp` / `appVersion` heartbeat update, cache-friendly JSON response (`cacheTtlSeconds`: `7200` ACTIVE, `3600` WARNING, `900` GRACE/SUSPENDED) |
| `POST /api/webhooks/payments/[provider]` (`app/api/webhooks/payments/[provider]/route.ts`) | HMAC-SHA256 (`X-CNIT-Signature` / `X-Webhook-Signature`) verified with `timingSafeStringEqual` against `PAYMENT_WEBHOOK_SECRET` (`503` if unset, `401` if invalid) | Supports `bkash`, `sslcommerz`, `generic`; enforces strict `gatewayRef` idempotency (`{provider}:{gatewayRef}`), creates `AUTO_GATEWAY` payment, and settles atomically via `settleVerifiedPayment()` |
| `POST /api/cron/daily-billing` (`app/api/cron/daily-billing/route.ts`) | `Authorization: Bearer ${CRON_SECRET}` verified with `timingSafeStringEqual` (`503` if unset, `401` on mismatch) | Runs 3 sequential idempotent jobs: (1) auto-invoice recurring services & `DATE`-triggered installments within `autoInvoiceDaysBefore`, (2) mark past-due `SENT`/`PARTIAL` invoices `OVERDUE` & batch-sync all `SoftwareInstance` states (bounded concurrency = 5), (3) dispatch idempotent reminders (upcoming 1–3d, overdue day 1, 24h final suspension warning, and suspension alert) |

---

## 3. Automated End-to-End Verification Results (Laragon `cnit_hq_v2`)

Executed a live integration test against Laragon MySQL (`cnit_hq_v2`) and verified all assertions before cleaning up every synthetic test record:

| Test Case | Verified Outcome |
|---|---|
| **Month-end billing cycle rollover** | `addBillingCycle("2026-01-31", "MONTHLY")` → `"2026-02-28"` (no March spillover) |
| **Idempotent recurring invoice** | 1st call created `INV-2026-0001` (`created: true`, `5000 BDT`); 2nd call returned `created: false` with the exact same invoice ID |
| **Idempotent installment invoice** | 1st call created `INV-2026-0002` (`created: true`) & set installment `INVOICED`; 2nd call returned `created: false` |
| **Service-level kill-switch** | Installment 10 days overdue (`> 5 graceDays`) transitioned `SoftwareInstance`: `ACTIVE → SUSPENDED` (`locked: true`) |
| **Manual grace override** | Setting `manualOverrideUntil = tomorrow` transitioned instance `SUSPENDED → WARNING` (`locked: false`); clearing override restored `SUSPENDED` |
| **Partial payment + idempotent re-settle** | Settling `4,000 / 10,000 BDT` updated invoice to `PARTIAL`, kept installment `INVOICED`, posted 1 `INCOME` ledger row; calling `settleVerifiedPayment()` a second time returned `alreadySettled: true` with exactly **1** ledger row |
| **Full payment + auto-unlock** | Settling remaining `6,000 BDT` updated invoice to `PAID`, updated installment to `PAID`, posted 2nd `INCOME` ledger row, and transitioned license `SUSPENDED → ACTIVE` (`licenseUnlocked: true`) |
| **`GET /api/v1/license/status`** | Invalid key returned `401`; valid key returned `200` with exact keys: `valid`, `status`, `locked`, `appName`, `serviceName`, `dueAmount`, `currency`, `overdueCount`, `earliestDueDate`, `overrideUntil`, `message`, `cacheTtlSeconds`, `checkedAt` |

---

## 4. Environment Variables Reference

Add these optional variables to `.env.local` (local dev) and VPS `.env` (production) when activating gateways or external reminders:

```env
# Required to accept live auto-payment webhooks (POST /api/webhooks/payments/[provider])
PAYMENT_WEBHOOK_SECRET=""

# Optional fallback signing secret for outbound SoftwareInstance cache-clear unlock webhooks
LICENSE_WEBHOOK_SECRET=""

# Optional SMS Gateway Adapter (e.g. MiMSMS; gracefully logs SKIPPED if unset)
SMS_GATEWAY_URL=""
SMS_GATEWAY_API_KEY=""
SMS_SENDER_ID="CodeNextIT"

# Optional Email / WhatsApp Webhook Adapters (gracefully log SKIPPED if unset)
EMAIL_WEBHOOK_URL=""
EMAIL_WEBHOOK_API_KEY=""
WHATSAPP_WEBHOOK_URL=""
WHATSAPP_WEBHOOK_API_KEY=""
```

> `CRON_SECRET` is already configured in `.env.v2.example` and required for `POST /api/cron/daily-billing` (aaPanel daily 9:00 AM cron job).

---

## 5. Ready for Phase 2C

All server-side billing engines, Server Actions, machine license APIs, webhooks, and cron endpoints are live and type-safe. Next step is **Phase 2C**: building the modular v2 UI pages (`/billing/services`, `/billing/licenses`, upgraded `/finance/invoices`, `/clients` v2, and Client Portal `/portal/invoices` payment proof upload).
