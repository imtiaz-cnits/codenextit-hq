# CodeNext IT HQ v2 — Read-Only Supabase → MySQL Data Migration Report

**Branch:** `v2-prisma-mysql`  
**Stack:** Prisma `6.19.3` (MySQL `cnit_hq_v2`) · Better Auth `1.7.30` · TypeScript Strict Mode  
**Status:** Ready for Manual Execution (**NOT executed automatically against live Supabase**)

---

## 1. Executive Summary

Built a **100% read-only, idempotent, UUID-preserving CLI migration suite** under `scripts/` to import all live Supabase production data (Auth users, profiles, RBAC, clients, HR/attendance/leave/payroll, CRM/delivery/finance, Vault folders & ciphertext credentials, nested Notes, domains, reminders, generator logs, notifications, and optional Supabase Storage objects) into the new Prisma MySQL database (`cnit_hq_v2`).

### Key Guarantees
- **100% Read-Only on Supabase:** Zero `insert`, `update`, `upsert`, `delete`, or Storage mutation calls exist anywhere in `scripts/`. Every Supabase call is strictly `SELECT` (`.select("*").range(...)`), `auth.admin.listUsers(...)`, or Storage `.list()`/`.download()`.
- **Next.js Decoupled:** Never reads `NEXT_PUBLIC_SUPABASE_*` or requires Supabase env vars in `.env.local`. Reads isolated source credentials strictly from `SOURCE_SUPABASE_URL` and `SOURCE_SUPABASE_SERVICE_ROLE_KEY` in `.env.migration` (gitignored).
- **Idempotent & Re-Runnable:** Uses Prisma `upsert` keyed by exact source UUIDs (and natural composite unique keys where appropriate) so you can run it now for local testing and re-run it on VPS cutover day without duplicating rows.
- **Zero-Loss Local Bootstrap Reconciliation:** Safely reconciles any local `super_admin` created via `prisma/create-admin.ts` whose email matches a live Supabase user (migrating its ID to the exact Supabase UUID while **preserving its existing Better Auth scrypt password**), and refuses to touch any local user that already owns business records.
- **Ciphertext & Content Preservation:** `VaultCredential.encryptedPassword` and `Note.content` are preserved verbatim without mutation.

---

## 2. File Inventory

| File | Lines | Responsibility |
| :--- | ---: | :--- |
| [`.env.migration.example`](file:///d:/Running%20Works/05.%20Personal%20Projects/CNIT%20Official%20Website/cnit-webapp/.env.migration.example) | 10 | Template for isolated migration credentials (`SOURCE_SUPABASE_URL`, `SOURCE_SUPABASE_SERVICE_ROLE_KEY`, `DATABASE_URL`, `MIGRATION_TEMP_PASSWORD`). |
| [`.gitignore`](file:///d:/Running%20Works/05.%20Personal%20Projects/CNIT%20Official%20Website/cnit-webapp/.gitignore) | 55 | Explicitly ignores `.env.migration` while allowing `!.env.migration.example`. |
| [`scripts/migrate-from-supabase.ts`](file:///d:/Running%20Works/05.%20Personal%20Projects/CNIT%20Official%20Website/cnit-webapp/scripts/migrate-from-supabase.ts) | 302 | CLI entry point: flag parsing, isolated env loading, DB ID preloading for `--only` runs, topological group orchestration, summary output. |
| [`scripts/migration/types.ts`](file:///d:/Running%20Works/05.%20Personal%20Projects/CNIT%20Official%20Website/cnit-webapp/scripts/migration/types.ts) | 77 | Strict TypeScript interfaces (`MigrationContext`, `MigrationOptions`, `ALL_MIGRATION_GROUPS`, cross-phase link buffers). |
| [`scripts/migration/utils.ts`](file:///d:/Running%20Works/05.%20Personal%20Projects/CNIT%20Official%20Website/cnit-webapp/scripts/migration/utils.ts) | 390 | 1,000-row paginated `fetchAllRows`, dotenv parser, CLI flag parser, strict typed converters, `topologicalSortByParent`, summary table printer. |
| [`scripts/migration/migrate-auth-workspace.ts`](file:///d:/Running%20Works/05.%20Personal%20Projects/CNIT%20Official%20Website/cnit-webapp/scripts/migration/migrate-auth-workspace.ts) | 652 | `WorkspaceSetting` (+ `ticket_webhook_settings`), `Role` (`custom_roles` + system roles), paginated `auth.admin.listUsers` + `profiles` merge, local bootstrap reconciliation, Better Auth `Account` provisioning, `UserRole`, `RolePermission`, `UserPermission`. |
| [`scripts/migration/migrate-clients-hr.ts`](file:///d:/Running%20Works/05.%20Personal%20Projects/CNIT%20Official%20Website/cnit-webapp/scripts/migration/migrate-clients-hr.ts) | 583 | `clients` → `Client` / `VaultFolder` split + `User.clientId` backfill; `Employee` (deduped `@unique` guards), `Holiday`, `AttendanceLog`, `LatePermission`, `LeaveRequest`, `SalarySheet`. |
| [`scripts/migration/migrate-finance-delivery.ts`](file:///d:/Running%20Works/05.%20Personal%20Projects/CNIT%20Official%20Website/cnit-webapp/scripts/migration/migrate-finance-delivery.ts) | 989 | Delivery (`Project` + `project_members` merge, `Task`, `TimeLog`, `Ticket`, `TicketComment`) followed by Finance (`Lead`, `Agreement`, `Quote`, `QuoteItem`, `Invoice`, `InvoiceItem`, `Transaction` with dynamic `founder_name` → `founderUserId` matching). |
| [`scripts/migration/migrate-vault-notes-ops.ts`](file:///d:/Running%20Works/05.%20Personal%20Projects/CNIT%20Official%20Website/cnit-webapp/scripts/migration/migrate-vault-notes-ops.ts) | 989 | Topological `VaultFolder` (including client-linked folders), `VaultCredential`, `VaultCredentialAccess`, `VaultFolderAccess`, `VaultAuditLog`; topological `NoteFolder`, `Note`, `NoteAccess`, `NoteFolderAccess`; `ClientDomain`, `RecurringReminder`, `Generator`, run/refueling/maintenance logs, `Notification`. |
| [`scripts/migration/migrate-files.ts`](file:///d:/Running%20Works/05.%20Personal%20Projects/CNIT%20Official%20Website/cnit-webapp/scripts/migration/migrate-files.ts) | 365 | Optional `--with-files` recursive Storage downloader (`vault_attachments`, `note_assets`, `branding`, `avatars`) → `LocalDiskStorageProvider` (`./storage`) + `StoredFile` registry + FK backfill (`WorkspaceSetting.logoFileId`, `VaultCredential.attachmentFileId`, `Note.audioFileId`). |

---

## 3. Topological Import Order & Table Mapping Matrix

Groups execute in strict FK-safe order (and existing MySQL parent IDs are preloaded concurrently via `Promise.all()` so `--only=<groups>` works incrementally):

| Order | Group | Supabase Source Table(s) | Prisma MySQL Model(s) | Key Transformations & Edge-Case Guards |
| :---: | :--- | :--- | :--- | :--- |
| 1 | `workspace` | `workspace_settings`, `ticket_webhook_settings` | `WorkspaceSetting` | Merges both singletons into `singletonKey = "default"`; records `logo_url` for optional file linking. |
| 2 | `users` | `auth.users` (paginated), `profiles`, `custom_roles`, `user_roles`, `role_permissions`, `user_permissions` | `Role`, `User`, `Account`, `UserRole`, `RolePermission`, `UserPermission` | Reconciles local bootstrap admin email collisions preserving existing scrypt hash; creates Better Auth credential `Account` only when missing (never overwrites existing passwords). |
| 3 | `clients` | `clients` | `Client` (+ `User.clientId` update) | Splits `is_vault_folder === true` out of `clients`; backfills `User.clientId` for portal users. |
| 4 | `hr` | `employees`, `company_holidays`, `attendance`, `late_permissions`, `leave_requests`, `salary_sheets` | `Employee`, `Holiday`, `AttendanceLog`, `LatePermission`, `LeaveRequest`, `SalarySheet` | Guards `@unique` collisions on `userId` & `employeeCode`; upserts composite uniques `[employeeId, date]` & `[employeeId, month]`; skips deprecated singular `salary_sheet`. |
| 5 | `delivery` | `projects`, `project_members`, `tasks`, `time_logs`, `tickets`, `ticket_comments` | `Project`, `Task`, `TimeLog`, `Ticket`, `TicketComment` | Runs **before** `finance` so `projectId` FKs resolve; merges `project_members` into `Project.teamMembers` JSON. |
| 6 | `finance` | `leads`, `agreements`, `quotes`, `quote_items`, `invoices`, `invoice_items`, `transactions` | `Lead`, `Agreement`, `Quote`, `QuoteItem`, `Invoice`, `InvoiceItem`, `Transaction` | Uppercases all status enums (`cancelled → VOID`); sets `Invoice.paidAmount = Math.max(paid_amount, total)` when `status === "PAID"`; matches legacy `founder_name` dynamically to `User.id`; skips deprecated `expense_entries`, `income_entries`, `investments`. |
| 7 | `vault` | `clients` (vault rows + referenced non-vault clients), `credentials`, `credential_access`, `folder_access`, `credential_audit_logs` | `VaultFolder`, `VaultCredential`, `VaultCredentialAccess`, `VaultFolderAccess`, `VaultAuditLog` | Parent-first topological sort on `VaultFolder`; synthesizes client-linked `VaultFolder` rows (`clientId = id`) when credentials/folder_access reference a non-vault client; preserves `encrypted_password` verbatim. |
| 8 | `notes` | `note_folders`, `notes`, `note_access`, `note_folder_access` | `NoteFolder`, `Note`, `NoteAccess`, `NoteFolderAccess` | Parent-first topological sort on `NoteFolder`; preserves `Note.content` and queues `audio_url` for optional file linking. |
| 9 | `ops` | `client_domains`, `recurring_reminders`, `generators`, `generator_run_logs`, `generator_refueling_logs`, `generator_maintenance_logs`, `notifications` | `ClientDomain`, `RecurringReminder`, `Generator`, `GeneratorRunLog`, `GeneratorRefuelingLog`, `GeneratorMaintenanceLog`, `Notification` | Maps `reminder_value ?? reminder_days`; skips rows missing required dates with clear warnings. |
| 10 | `--with-files` | Storage buckets: `vault_attachments`, `note_assets`, `branding`, `avatars` | `StoredFile` + `./storage/migrated/...` | Recursive bucket listing (dry-run lists only without downloading); safe path-traversal-proof keys; links `logoFileId`, `attachmentFileId`, `audioFileId`. |

---

## 4. Verification Results

All checks were executed locally without connecting to or modifying live Supabase data:

| Check | Command / Scope | Result |
| :--- | :--- | :--- |
| **TypeScript Compile** | `npx next typegen` + `npx tsc --noEmit` | **PASS** — `0` errors (`TSC_EXIT=0`) |
| **Explicit `any` Audit** | Regex scan across all 8 files in `scripts/` | **PASS** — `0` matches |
| **Supabase Read-Only Audit** | Scan for `.insert/.update/.upsert/.delete/.upload/.remove/.move/.copy` on Supabase | **PASS** — `0` matches |
| **Env Decoupling Audit** | Scan for `process.env.NEXT_PUBLIC_SUPABASE*` in `scripts/` | **PASS** — `0` matches |
| **CLI `--help` Smoke Test** | `npx tsx scripts/migrate-from-supabase.ts --help` | **PASS** — Exit `0`, prints full usage guide |
| **CLI Missing-Env Guard** | `npx tsx scripts/migrate-from-supabase.ts --dry-run --env=.nonexistent` | **PASS** — Exit `1`, clean actionable error pointing to `.env.migration.example` |
| **CLI Group Validation** | `npx tsx scripts/migrate-from-supabase.ts --only=invalid_group` | **PASS** — Exit `1`, lists allowed groups |

> **Note on `--env` vs `--env-file`:** Node.js 20+ natively intercepts `--env-file=<path>` at the runtime level (failing with exit code `9` if the file does not exist). The CLI automatically loads `.env.migration` by default and also supports `--env=<path>` cleanly without colliding with Node's flag.

---

## 5. Exact PowerShell Commands to Run the Migration

### Step 1: Prepare `.env.migration` (One-Time Setup)
Copy the template and fill in your live Supabase URL, `service_role` key (used strictly read-only), target MySQL `DATABASE_URL`, and optional `MIGRATION_TEMP_PASSWORD`:

```powershell
Copy-Item .env.migration.example .env.migration
notepad .env.migration
```

### Step 2: Run `--dry-run` First (Zero MySQL Writes)
Verify row counts, enum mappings, orphan warnings, and local bootstrap admin reconciliation before writing anything to `cnit_hq_v2`:

```powershell
npx tsx scripts/migrate-from-supabase.ts --dry-run
```

*(Include Storage bucket object counts in the dry run too:)*
```powershell
npx tsx scripts/migrate-from-supabase.ts --dry-run --with-files
```

### Step 3: Run Full Database Import into MySQL (`cnit_hq_v2`)
Imports all 9 groups in topological order with a temporary Better Auth password for newly imported users (existing local admin password is preserved automatically):

```powershell
npx tsx scripts/migrate-from-supabase.ts --temp-password="ChangeMe@2027!"
```

*(Or rely on `MIGRATION_TEMP_PASSWORD` already set in `.env.migration`:)*
```powershell
npx tsx scripts/migrate-from-supabase.ts
```

### Step 4: Optional — Sync Supabase Storage Files (`--with-files`)
Downloads `vault_attachments`, `note_assets`, `branding`, and `avatars` into `./storage` and links `StoredFile` FKs:

```powershell
npx tsx scripts/migrate-from-supabase.ts --with-files
```

### Step 5: Optional — Partial / Incremental Group Sync (`--only=...`)
Re-sync specific domains at any time (for example, refreshing users, clients, and finance right before VPS cutover):

```powershell
npx tsx scripts/migrate-from-supabase.ts --only=users,clients,finance
```

> **Security Tip:** Once your local test import is complete, delete `.env.migration` (or store it only in your password manager) so the live Supabase `service_role` key is not left sitting on disk unnecessarily.
