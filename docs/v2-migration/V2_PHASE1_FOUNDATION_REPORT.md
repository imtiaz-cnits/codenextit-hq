# CodeNext IT HQ — v2 Phase 1 Foundation Implementation Report

**Date:** December 19, 2026  
**Branch:** `v2-prisma-mysql` (branched cleanly from `main`)  
**Scope:** Prisma + MySQL + Better Auth + Server-Side Granular RBAC + Pluggable Storage Adapter (`LOCAL` / `R2`)

---

## 1. Executive Summary

Phase 1 Foundation for migrating **CodeNext IT HQ** off Supabase to a self-hosted **Next.js App Router + Prisma + MySQL + Better Auth** stack is complete and verified.

### Key Compliance & Verification Results
- **Zero Breaking Changes:** All existing Supabase files, pages, and routes remain untouched and compiling cleanly for incremental Phase 2–4 migration.
- **No `src/` Directory:** Project root layout strictly follows `.agents/rules/cnit.md`.
- **Zero `any` Types:** `0` explicit `any` occurrences across all 11 newly created v2 TypeScript files.
- **100% UUID Primary Keys:** All **50 / 50** Prisma models use `@id @default(uuid()) @db.Char(36)` so live Supabase UUIDs can be imported verbatim without remapping foreign keys.
- **Schema Validation (`npx prisma validate`):** **Passed** (`Prisma CLI 6.19.3`).
- **Client Generation (`npx prisma generate`):** **Passed** (`@prisma/client@6.19.3`).
- **Type Check (`npx tsc --noEmit`):** **Passed (0 errors)**.
- **Storage Security Smoke Test:** `LocalDiskStorageProvider` blocked **7 / 7** path-traversal and null-byte payloads (`../`, `vault/../../.env`, `\0`, `.`, `..`, empty keys).
- **Database Safety:** `npx prisma db push` was **not** executed automatically; awaiting Laragon `cnit_hq_v2` `DATABASE_URL` confirmation.

---

## 2. Dependency Changes (`package.json`)

### Installed Packages
| Package | Version | Purpose |
|---|---|---|
| `@prisma/client` | `^6.19.3` | Type-safe MySQL ORM client |
| `prisma` (dev) | `^6.19.3` | Prisma CLI (`validate`, `generate`, `db push`, migrations) |
| `better-auth` | `^1.7.30` | Self-hosted HttpOnly cookie auth + Prisma adapter + Next.js integration |
| `tsx` (dev) | `^4.23.16` | Running `prisma/seed.ts` and future data-migration scripts |
| `zod` | `^4.3.6` | Already installed; verified present |

> **Why Prisma `6.19.3` LTS instead of `latest`?** At audit/install time, npm's `prisma@latest` resolved to pre-release **`8.0.0-rc.45`**, which is outside `better-auth@1.7.30`'s peer dependency range (`^5.0.0 || ^6.0.0 || ^7.0.0`) and breaks classic `datasource db { url = env("DATABASE_URL") }`. Pinning to stable **`6.19.3`** ensures zero adapter friction with Laragon MySQL, VPS MySQL, Better Auth, and Next.js 16.

### Removed Unused Legacy Packages (Zero Imports Verified)
- `openai`
- `flatpickr`
- `react-flatpickr`
- `@dnd-kit/sortable`
- `@dnd-kit/utilities`

> **Preserved for Phase 1:** `@tiptap/*` packages were intentionally kept because unreferenced legacy files `lib/tiptap/collapsible-block.tsx` and `lib/tiptap/collapsible-heading.tsx` still import them; removing them without deleting existing files would break `tsc`.

---

## 3. Complete File Inventory & Architecture

### 3.1 Prisma Schema & Seed

| File | Description |
|---|---|
| `prisma/schema.prisma` | Complete 50-model MySQL schema (`@db.Char(36)` UUID PKs, `@db.Decimal(12, 2)` money fields, `@db.LongText` rich-text/encrypted fields, explicit `@@index` on FKs & hot query paths) |
| `lib/prisma.ts` | Next.js dev hot-reload safe `PrismaClient` singleton |
| `prisma/seed.ts` | Idempotent `upsert` seeder for 5 system roles, 23 module permission keys, and singleton `WorkspaceSetting` |

#### Prisma Model Map (50 Models across 9 Domains)
1. **Auth, RBAC & Workspace (9 models):** `User`, `Session`, `Account`, `Verification`, `Role`, `UserRole`, `RolePermission`, `UserPermission`, `WorkspaceSetting` (singleton via `singletonKey = "default"`, unifying branding, currency/VAT/timezone, attendance office hours, and ticket webhook settings).
2. **Pluggable Storage Registry (1 model):** `StoredFile` (`driver: LOCAL | R2`, `storageKey`, `originalName`, `mimeType`, `sizeBytes`, `scope`, `entityId`, `uploadedById`).
3. **CRM, Unified Billing & Dual-Verification Payments (11 models):** `Lead`, `Client`, `Agreement`, `ClientService`, `ProjectInstallment`, `Quote`, `QuoteItem`, `Invoice` (with `idempotencyKey` & `paidAmount`), `InvoiceItem`, `Payment` (`source: ADMIN_MANUAL | CLIENT_PROOF | AUTO_GATEWAY`, `verificationStatus: PENDING | VERIFIED | REJECTED`, `trxId`, `proofFileId`, `gatewayRef`), `Transaction` (double-entry ledger with dynamic `founderUserId` FK instead of hardcoded founder names).
4. **Service-Level Kill-Switch & Notifications (3 models):** `SoftwareInstance` (`serviceId` unique, `appDomain`, `licenseKeyPrefix`, `licenseKeyHash`, `webhookUnlockUrl`, `status: ACTIVE | WARNING | GRACE | SUSPENDED`, `manualOverrideUntil`, `lastPingAt`), `NotificationLog` (with `idempotencyKey`), `Notification` (in-app notifications).
5. **HR & Payroll (6 models):** `Employee` (unique nullable `userId` mapping Supabase `profile_id`), `AttendanceLog`, `LatePermission`, `Holiday`, `LeaveRequest` (supports half-day & `startTime`), `SalarySheet`.
6. **Delivery & Support (5 models):** `Project`, `Task`, `TimeLog`, `Ticket`, `TicketComment`.
7. **Vault — Decoupled from `clients` (5 models):** `VaultFolder` (dedicated table with optional `clientId` link—never mixed into `clients`), `VaultCredential`, `VaultCredentialAccess`, `VaultFolderAccess`, `VaultAuditLog`.
8. **Collaborative Notes (4 models):** `NoteFolder` (nested `parentId` hierarchy), `Note`, `NoteAccess`, `NoteFolderAccess`.
9. **Operations & Generator Logs (6 models):** `ClientDomain`, `RecurringReminder`, `Generator`, `GeneratorRunLog`, `GeneratorRefuelingLog`, `GeneratorMaintenanceLog`.

#### Seeded System Roles & Default Module Permissions (`prisma/seed.ts`)
Covers all **20** existing `STAFF_GROUPS` module keys (`dashboard`, `vault`, `notes`, `team`, `attendance`, `leave`, `infrastructure_generator`, `domain_tracker`, `reminders_renewals`, `leads_pipeline`, `clients`, `agreements`, `projects`, `tasks`, `finance_quotes`, `finance_invoices`, `finance_transactions`, `payroll`, `finance_reports`, `settings`) plus **3** new v2 keys (`billing_services`, `billing_licenses`, `support_tickets`):

- **`super_admin`** & **`admin`:** All 23 modules enabled (`super_admin` also bypasses module checks in `lib/rbac.ts`).
- **`project_manager`:** 20 operational/CRM/delivery/invoicing/billing modules enabled (`finance_transactions`, `finance_reports`, `payroll` disabled by default).
- **`staff`:** 9 everyday modules (`dashboard`, `vault`, `notes`, `attendance`, `leave`, `projects`, `tasks`, `support_tickets`, `settings`).
- **`client`:** 0 staff modules (Client Portal routes only).

---

### 3.2 Better Auth & Server-Side RBAC Engine

| File | Description |
|---|---|
| `lib/auth.ts` | Configures `betterAuth` with `prismaAdapter(prisma, { provider: "mysql" })`, UUID generation (`advanced.database.generateId: "uuid"`), strict HttpOnly cookies (`sameSite: "lax"`, `secure` in production), `emailAndPassword.disableSignUp: true` (invite/admin-provisioned only), optional Google OAuth (`disableSignUp: true` when `GOOGLE_CLIENT_ID` & `GOOGLE_CLIENT_SECRET` are set), `nextCookies()` plugin, and read-only additional user fields (`isActive`, `clientId`, `designation`). |
| `app/api/auth/[...all]/route.ts` | Next.js App Router handler (`GET`, `POST`, `PATCH`, `PUT`, `DELETE`) via `toNextJsHandler(auth)`. |
| `lib/auth-client.ts` | Client-side React auth hooks (`createAuthClient` from `better-auth/react`) exporting `signIn`, `signOut`, `useSession`, `getSession`. |
| `lib/rbac.ts` | Server-only RBAC helpers (`next/headers` enforced): `getServerSession()`, `getEffectivePermissions(userId)` (concurrent `Promise.all` merging `role_permissions` + `user_permissions` while subtracting `isEnabled: false` revocations), `requireStaff()`, `requireAdmin()`, `requireModule(moduleKey)`, `requireClientPortal()`, and typed `AuthError(message, 401 \| 403)`. |

---

### 3.3 Pluggable File Storage Adapter & Authenticated File Route

| File | Description |
|---|---|
| `lib/storage/types.ts` | `StorageProvider` contract (`driver`, `put`, `getStream`, `delete`) supporting `"LOCAL" \| "R2"`. |
| `lib/storage/local-disk.ts` | Stores files privately under `STORAGE_LOCAL_DIR` (`./storage`, outside `public/`, added to `.gitignore`) with `path.resolve` boundary checks blocking path traversal and null bytes. |
| `lib/storage/r2.ts` | S3/Cloudflare R2 adapter stub validating `R2_ACCOUNT_ID`, `R2_BUCKET_NAME`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`, `R2_ENDPOINT` when `STORAGE_DRIVER=r2`. |
| `lib/storage/index.ts` | Driver factory (`getActiveStorageDriver()`, `getStorageProvider(driver)`) enabling seamless mixed `LOCAL` + `R2` serving per `StoredFile.driver`. |
| `app/api/files/[id]/route.ts` | Authenticated streaming endpoint checking Better Auth session + `isActive` + scope-specific ownership/RBAC before streaming with `X-Content-Type-Options: nosniff`, `Cache-Control: private, no-store`, and forced `attachment` disposition for HTML/SVG/non-previewable MIME types. |

#### File Scope Authorization Matrix (`app/api/files/[id]/route.ts`)
| `FileScope` | Allowed Callers |
|---|---|
| `BRANDING` / `AVATAR` | Any authenticated active staff or client user |
| `VAULT_ATTACHMENT` | Staff with `vault` module AND (`isAdmin`, credential creator, direct `VaultCredentialAccess`, or parent `VaultFolderAccess`/creator) |
| `NOTE_ASSET` | Staff with `notes` module AND (`isAdmin`, note creator, `NoteAccess`, or `NoteFolderAccess`) |
| `PAYMENT_PROOF` | Staff (`isAdmin`, `finance_invoices`, or `billing_services`) OR owning client matching `Payment.clientId` / uploader |
| `TICKET_ATTACHMENT` | Staff (`isSuperAdmin` or `support_tickets`) OR owning client matching `Ticket.clientId` / uploader |
| `GENERAL` | Any active staff member OR original uploader |

---

## 4. Environment Configuration (`.env.v2.example`)

Added `.env.v2.example` (whitelisted via `!.env.v2.example` in `.gitignore`, while `.env` / `.env.local` remain ignored):

| Variable | Example / Notes |
|---|---|
| `DATABASE_URL` | `mysql://root:@127.0.0.1:3306/cnit_hq_v2` |
| `BETTER_AUTH_SECRET` | Strong 32+ byte random hex string |
| `BETTER_AUTH_URL` | `http://localhost:3000` (or live `https://...` URL on VPS) |
| `NEXT_PUBLIC_APP_URL` | `http://localhost:3000` (or live `https://...` URL on VPS) |
| `GOOGLE_CLIENT_ID` / `GOOGLE_CLIENT_SECRET` | Optional (leave empty for email + password only) |
| `STORAGE_DRIVER` | `local` (default) or `r2` |
| `STORAGE_LOCAL_DIR` | `./storage` |
| `R2_*` | Optional until switching `STORAGE_DRIVER=r2` |
| `CRON_SECRET` | Secret for automated billing & kill-switch cron routes |
| `REMINDERS_FEED_SECRET` | Secret for `.ics` reminders calendar feed |
| `VAULT_ENCRYPTION_KEY` | Vault AES encryption master key |
| `GEMINI_API_KEY` | Audio transcription API key |

---

## 5. Next Steps (Local Laragon Bootstrap)

1. In Laragon MySQL (HeidiSQL / phpMyAdmin / CLI), create an empty database:
   ```sql
   CREATE DATABASE cnit_hq_v2 CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
   ```
2. Copy the required variables from `.env.v2.example` into `.env.local` (ensure `DATABASE_URL` points to `cnit_hq_v2` and set `BETTER_AUTH_SECRET`).
3. Push the schema and run the idempotent seed script:
   ```powershell
   npx prisma db push
   npx tsx prisma/seed.ts
   ```
4. Once tables and system roles are verified in Laragon MySQL, we are ready to begin **Phase 2** (Unified Billing, Dual-Verification Payments, Client Services, and Service-Level License Kill-Switch).
