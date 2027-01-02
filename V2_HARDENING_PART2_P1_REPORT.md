# CodeNext IT HQ v2 — Hardening Sprint Part 2 Report

- **Date:** 2026-12-30
- **Branch / Base Commit:** `v2-prisma-mysql` @ `ebe21ef` (Part 1 + Part 2 uncommitted, ready for review/commit)
- **Previous Reports:** [V2_FULL_CODE_LOGIC_AUDIT_REPORT.md](file:///d:/Running%20Works/05.%20Personal%20Projects/CNIT%20Official%20Website/cnit-webapp/V2_FULL_CODE_LOGIC_AUDIT_REPORT.md), [V2_HARDENING_PART1_P0_REPORT.md](file:///d:/Running%20Works/05.%20Personal%20Projects/CNIT%20Official%20Website/cnit-webapp/V2_HARDENING_PART1_P0_REPORT.md)
- **Schema / DB Changes:** **None** in Part 2 (zero `DROP TABLE`, zero destructive migrations; existing DB tables & legacy rows preserved untouched)
- **UI Safety:** `/login` and `components/auth/*` were **not touched** (`LOGIN_TOUCHED=0`)

---

## 1. Support Tickets Module — Completely Removed (`TICKET_REFS=0`)

- **Deleted runtime files (5):**
  - `app/(client)/portal/tickets/page.tsx` (and directory)
  - `components/portal/portal-tickets-view.tsx`
  - `app/actions/tickets.ts`
  - `app/api/public/tickets/route.ts` (and empty `app/api/public/` directory)
  - `components/settings/webhooks-tab.tsx`
- **Cleaned up all references:**
  - `components/shell/app-shell.tsx`: removed `Support` (`/portal/tickets`) nav item and unused `LifeBuoy` import.
  - `app/(client)/portal/page.tsx` & `components/portal/portal-home-view.tsx`: removed `prisma.ticket.count`, `openTicketsCount`, `Open Tickets` KPI card (clean 3-column grid), and `Support Desk` CTA.
  - `components/settings/settings-view.tsx` & `app/actions/settings.ts`: removed `Webhooks` tab (`md:grid-cols-3`, `md:max-w-[580px]`), `toggleTicketWebhook`, `revealTicketWebhookSecret`, `rotateTicketWebhookSecret`, and ticket webhook fields from `SerializedWorkspaceAdminSettings`.
  - `prisma/seed.ts`: removed dormant `support_tickets`, `leads_pipeline`, `tasks`, and `payroll` keys from `ALL_MODULE_KEYS` and role seeds. *(Note: `ALL_MODULE_CATALOG` in `components/settings/user-access-modals.tsx` already derives dynamically from `STAFF_GROUPS`.)*
  - `app/api/files/upload/route.ts` & `app/api/files/[id]/route.ts`: removed `TICKET_ATTACHMENT` upload acceptance (`CLIENT_ALLOWED_SCOPES` is now `PAYMENT_PROOF` only) and safely denied reads (`return false;`) on any legacy `TICKET_ATTACHMENT` file row.
  - `components/delivery/projects-view.tsx`: updated delete confirmation copy to omit tickets.
  - DB models (`Ticket`, `TicketComment`, `WorkspaceSetting.ticketWebhook*`) remain non-destructively intact in `prisma/schema.prisma`.

---

## 2. 100% `BDT (৳)`-Only Completion (`REMAINING_USD_SELECTS=0`)

- **Domains (`app/actions/domains.ts`, `app/api/domains/route.ts`, `components/ops/domain-form-sheet.tsx`, `components/ops/domains-view.tsx`):**
  - Locked all new domains and renewal ledger expenses strictly to `BDT (৳)`.
  - Preserved all **6** existing legacy `USD` rows in `client_domains` untouched: edit sheet shows read-only `Legacy (USD) — preserved` and omits `currency` from update payload; list view tags them `Legacy USD`; Renew dialog requires entering a `BDT (৳)` amount to log a ledger expense without mutating `client_domains.currency`.
- **Reminders (`app/actions/reminders.ts`, `app/api/reminders/route.ts`, `components/ops/reminder-form-sheet.tsx`):**
  - Locked all new reminders and expense postings strictly to `BDT (৳)` (omitting `currency` on edit if legacy non-`BDT`).
  - Added `[Completed YYYY-MM-DD]` marker guard inside `completeAndAdvanceReminder()` so `one_time` reminders cannot re-post duplicate `EXPENSE` rows or mutate linked domains on repeat completion.
- **Repo-wide check:** `SelectItem value="USD"` count across all `app/` and `components/` files is now **`0`**.

---

## 3. Security, File Isolation, Crypto, Auth & API Hardening

| Audit ID | Files Updated | Fix Summary |
| :--- | :--- | :--- |
| **P1-7** Vault IDOR & Privacy | `app/actions/vault.ts`, `app/api/vault/credentials/route.ts`, `app/api/files/[id]/route.ts` | Verified `scope === "VAULT_ATTACHMENT"`, `uploadedById === auth.userId`, and `entityId === null` (or matching self) before linking/attaching. Linked `storedFile.entityId` on API create/update. Removed blanket `if (access.isAdmin) return true` on `VAULT_ATTACHMENT` and delegated directly to canonical `canAccessCredential()` (preserving personal/unfiled credential privacy even from admins + ancestor traversal). Unlinked uploads are private strictly to the uploader. |
| **P1-8** Note Asset IDOR & Move ACL | `app/actions/notes.ts`, `app/api/notes/route.ts`, `app/api/notes/folders/route.ts`, `app/api/files/[id]/route.ts` | Removed `if (access.isAdmin || !entityId) return true` on `NOTE_ASSET`; unlinked uploads are private strictly to the uploader; validated `audioFileId` ownership & linked `entityId` on create/update; validated `audioUrl` scheme (`/api/files/` or `http:`/`https:` only). Enforced `canAccessNoteFolder(..., "EDIT")` on target parent folders when moving notes or folders. |
| **P1-17** Vault Crypto `AES-256-GCM` | `lib/crypto-server.ts` | Upgraded `encryptPassword()` to authenticated **`v2:<iv>:<authTag>:<ciphertext>` (`aes-256-gcm`)** with 12-byte random IV and auth tag. Preserved **100% verbatim backward decryption** for legacy `iv:ciphertext` (`aes-256-cbc`) credentials. Verified **45/45** existing Laragon credentials decrypt + fresh `v2:` round-trip & tampered-tag rejection pass. |
| **P1-15** Team Deactivation, Last SA & `cookieCache` | `app/actions/team.ts`, `app/actions/settings.ts`, `lib/rbac.ts` | `toggleEmployeeStatus(DISABLED|TERMINATED)` and `deleteEmployee()` now atomically set `users.isActive = false` and delete `sessions` (blocking self-disable/delete and last active `super_admin`). `updateUserRolesAndStatus()` protects the last active `super_admin` and requires `clientId` for `client` role. Non-SA `admin` users cannot modify/reset their own permission overrides. `changeMyPassword()` revokes sibling sessions (`id: { not: currentSessionId }`). `requireStaff()` now verifies fresh DB `isActive` concurrently with RBAC lookup, eliminating the 5-minute `cookieCache` stale window. |
| **P1-18** `/api/transcribe` Hardening | `app/api/transcribe/route.ts` | Restricted to `requireModule("notes", req.headers)`, enforced audio MIME allowlist (`webm`, `mp4`, `mpeg`, `ogg`, `wav`) and `15 MB` cap, and switched `GEMINI_API_KEY` from URL query string to `x-goog-api-key` header. |
| **P1-19** & **P2** Error Sanitization & Security Headers | `app/actions/_result.ts`, `app/api/domains/route.ts`, `app/api/reminders/route.ts`, `next.config.ts` | Sanitized Prisma/internal database errors in `_result.ts`, `/api/domains`, and `/api/reminders` (logging full errors server-side). Added `X-Frame-Options: SAMEORIGIN`, `X-Content-Type-Options: nosniff`, `Referrer-Policy: strict-origin-when-cross-origin`, and `Permissions-Policy` in `next.config.ts`. |

---

## 4. Billing, Ledger, Invoices, Generator, Project Hub & HR Fixes

| Audit ID | Files Updated | Fix Summary |
| :--- | :--- | :--- |
| **P1-9** & **P2** Unlock HMAC & SSRF | `lib/billing/license-engine.ts`, `lib/billing/helpers.ts` | Stopped signing unlock webhooks with `webhookSecretHash` or hardcoded `"cnit-license-unlock"`; now uses `process.env.LICENSE_WEBHOOK_SECRET` and skips cleanly with warning if unset. Hardened `validateWebhookUrl()` to block `localhost`, `127.0.0.0/8`, `0.0.0.0`, `::1`, `fc00::/7`, `fe80::/10`, `10.*`, `172.16-31.*`, `192.168.*`, `169.254.*`, `.local`, and `.internal`. |
| **P1-11** Ledger Row Protection | `app/actions/transactions.ts` | Blocked `updateTransaction()` and `deleteTransaction()` when `existing.paymentId !== null` with guidance to manage via Invoices / Payments. |
| **P1-13** Numbering Race | `lib/billing/helpers.ts`, `lib/billing/invoice-engine.ts`, `app/actions/invoices.ts`, `app/actions/quotes.ts` | Computed max numeric sequence for `INV-YYYY-XXXX` and `QT-YYYY-XXXX` (fixes lexicographical breakage at `>= 10000`) and added bounded 5-attempt `P2002` retry loops across `createInvoiceFromService`, `createInvoiceFromInstallment`, `createManualInvoice`, `createQuote`, and `convertQuoteToInvoice`. |
| **P1-20** Invoice `projectId` & Installment Sync | `app/actions/invoices.ts` | Persisted `projectId` on `updateInvoice()`, verified `project.clientId === clientId` (when set) on create & update, and marked linked `ProjectInstallment` as `PAID` when lowering invoice total transitions it to `PAID`. |
| **P1-16** Generator Active-Run Race | `app/actions/generator.ts` | Wrapped `startGeneratorRun()` check + create inside `prisma.$transaction()`, blocked editing active runs (`stoppedAt === null`) in `updateRunLog()`, checked overlapping intervals in `createManualRunLog()` and `updateRunLog()`, and switched `currentHours` updates to atomic `{ increment }`. |
| **P2** Verify / Studio / `lineTotal` Fallback | `app/verify/invoice/[id]/page.tsx`, `components/invoices/studio/invoice-a4-studio.tsx`, `app/actions/invoices.ts` | Public `/verify/invoice/[id]` now returns `notFound()` for `DRAFT` invoices. Quote Studio / blank previews point QR codes to the company website instead of broken `/verify/invoice/<quoteId>` URLs. Added `lineTotal > 0 ? lineTotal : quantity * unitPrice` fallback in `getInvoiceDetail()` and `listClientPortalInvoices()`. |
| **P2 / P3** Project Hub | `lib/project-hub.ts`, `app/actions/project-hub.ts`, `components/delivery/hub/hub-chat-panel.tsx` | Rewrote `isSingleBigEmoji()` with Unicode `\p{Extended_Pictographic}` so short Bangla words (`"হ্যাঁ"`, `"ওকে"`) render normally while 1–3 real emojis enlarge. Moved `import { z } from "zod"` above `z.enum(...)`. Added `placeholder="Edit your message..."` on inline edit `<Textarea>` and revoked `URL.createObjectURL` preview URLs when cleared/removed. |
| **P2** Attendance & Leave Privacy | `app/actions/attendance.ts`, `app/actions/leave.ts` | Fixed `isWeekendToday` to evaluate `todayDate.getUTCDay()`. Blocked non-admin `requestLatePermission()` from overwriting an already-`APPROVED` record. Stripped private `reason` text from `teamApprovedCalendar` entries for non-admin staff (except own rows). |

---

## 5. Verification Gate Results

| Check | Result | Exact Output / Details |
| :--- | :--- | :--- |
| Vault Legacy Decrypt + `v2:` GCM + Emoji + SSRF Smoke Test | **PASS** | `totalCreds: 45`, `legacyCbcCount: 45`, `okCount: 45`, `failCount: 0`, **`DECRYPT_OK: true`**, `gcmOk: true`, `tamperRejected: true`, `banglaHaa: false`, `banglaOk: false`, `englishOk: false`, `thumbsUp: true`, `hearts: true`, `fourEmojis: false`, `ssrfBlocked: 7/7`, `publicAllowed: true` |
| Static Compliance & Removal Scans | **PASS** | `TICKET_REFS=0`, `TICKET_ROUTES_DELETED=True`, `REMAINING_USD_SELECTS=0`, `SUPA_REFS=0`, `LOGIN_TOUCHED=0`, `NEW_EXPLICIT_ANY=0`, `NEW_LOWERCASE_RAW_HTML=0`, `NEW_CONFIRM_ALERT=0` |
| `npx prisma validate` | **EXIT 0** | `The schema at prisma\schema.prisma is valid` |
| `npx next typegen` | **EXIT 0** | `Types generated successfully` |
| `npx tsc --noEmit` | **EXIT 0** | Zero TypeScript errors |
| `npm run build` (Turbopack) | **NOTE** | Hit Next 16 Turbopack font-cache error (`next/font/google queries have exactly one entry` on untouched `Roboto_Mono` in `app/layout.tsx`) while `npm run dev` (`next dev --turbo`) remained running. |
| `npx next build --webpack` | **EXIT 0** | **`WEBPACK_BUILD_EXIT=0`** — compiled, type-checked, prerendered `21/21` static pages, generated **50 routes** (zero `/portal/tickets`, zero `/api/public/tickets`, zero Supabase env vars). |

---

## 6. Post-Sprint Operational Checklist

1. **Before Live Testing / Committing:** Stop `npm run dev`, run `npx prisma generate` (so the Part 1 `PROJECT_ATTACHMENT` enum and unique index reload into the running Windows Prisma DLL), and optionally run `npm run build` cleanly with Turbopack stopped.
2. **Environment Variable Check:** Set `LICENSE_WEBHOOK_SECRET` in `.env` / production if you want client apps to receive HMAC-signed instant unlock webhooks (`license-engine.ts` now skips safely without a hardcoded fallback when unset).
3. **Commit Readiness:** Both Hardening Sprint Part 1 (6 P0 blockers) and Part 2 (Support Tickets removal, 100% BDT-only lock, all P1 security/logic fixes) are currently in the working tree on `v2-prisma-mysql` — ready for review and commit.
