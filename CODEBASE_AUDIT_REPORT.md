# CodeNext IT HQ — Comprehensive Codebase Audit & Project Status Report

**Audit Date:** December 18, 2026  
**Repository:** `cnit-next` (`d:\Running Works\05. Personal Projects\CNIT Official Website\cnit-webapp`)  
**Scope:** Full read-only audit of `app/`, `components/`, `hooks/`, `integrations/`, `lib/`, configuration files, and SQL scripts against `.agents/rules/cnit.md`.

---

## 1. Executive Summary

### Overall Codebase Health: **Moderate-Low (Functional Core, High Security & Maintainability Debt)**

**CodeNext IT HQ** has grown rapidly into a rich multi-module Agency OS (CRM, Projects/Tasks, HR/Attendance/Leave, Finance/Ledger/Payroll, Vault, Collaborative Notes, Domain/Renewal Tracking, Generator Logs, and Client Portal). Most newer modules work end-to-end against Supabase, and `npx tsc --noEmit` passes cleanly. However, **critical security vulnerabilities**, **broken legacy/mock modules**, **extreme file monoliths (up to 8,730 lines)**, **zero RSC/Server Action adoption on pages**, **severe Supabase type drift**, and **widespread UI design-system drift** should be remediated before adding new features.

### Tech Stack & Build Verification

| Category | Technology / Version | Status / Notes |
|---|---|---|
| **Framework** | Next.js `16.2.4` (App Router) | `next.config.ts` is empty; `"dev": "next dev --turbo"` (`--turbo` flag is redundant in Next 16) |
| **UI Runtime** | React `19.2.4` / React DOM `19.2.4` | All 36 `page.tsx` files run strictly client-side (`"use client"`) |
| **Language** | TypeScript `^5` (`strict: true`) | **`npx tsc --noEmit` exits 0 (0 errors)**, masked by **510 explicit `any`** occurrences |
| **Styling & UI** | Tailwind CSS `^4`, `tw-animate-css ^1.4.0`, Radix UI / `shadcn/ui`, Lucide React `^1.14.0` | `Noto_Sans_Bengali` fallback properly configured in `app/globals.css` |
| **Backend / DB** | Supabase (`@supabase/supabase-js ^2.105.1`) | Direct browser queries + 14 REST Route Handlers (`app/api/`); **0 Server Actions** |
| **State / Fetching** | `@tanstack/react-query ^5.100.6`, React Context (`AuthProvider`, `MockProvider`, `ThemeProvider`) | React Query used **only** inside `lib/mock-store.tsx` |
| **Charts / DnD / PDF / Collab** | Recharts `^3.8.1`, `@dnd-kit/core ^6.3.1`, `jspdf ^4.2.1`, `pdf-lib 1.16.0`, `jszip ^3.10.1`, `yjs ^13.6.31` | TipTap packages (`@tiptap/* ^3.27.1`) are installed but **completely unused** by Notes |
| **Linting** | ESLint `^9`, `eslint-config-next 16.2.4` | Flat config (`eslint.config.mjs`) |

### Key Headline Metrics

- **Routes Audited:** 36 `page.tsx` files (20 listed in `STAFF_GROUPS`, 10 unlisted/orphan staff routes, 3 Client Portal routes, 3 Root/Auth routes) + 14 API route handlers (`app/api/**/route.ts`).
- **RSC Adoption:** **0 / 36** `page.tsx` files are Server Components (`app/layout.tsx` and `app/(staff)/layout.tsx` are the only non-loading/icon RSCs; `app/(client)/layout.tsx` is `"use client"`).
- **Server Actions (`"use server"`):** **0** (`app/actions/` directory does not exist).
- **Explicit `any` Count:** **510** matches across `app/`, `components/`, `hooks/`, `integrations/`, `lib/`.
- **Supabase Type Drift:** `integrations/supabase/types.ts` defines **29** tables and **0** views, while code queries **48+** distinct DB tables/views (**25 tables/views missing from `types.ts`**).
- **Monolith Footprint:** **11 files exceed 800 lines** (largest: `app/(staff)/notes/page.tsx` at **8,730 lines**).
- **`TODO` / `FIXME` / `HACK` Comments:** **0** explicit markers (though several unimplemented stubs exist via `toast.info("... coming soon")` / `"Phase 3"` and commented-out code).

---

## 2. Project & Module Inventory

### 2.1 Directory Structure Overview

```text
cnit-webapp/
├── app/
│   ├── layout.tsx, page.tsx, globals.css, icon.tsx, loading.tsx
│   ├── login/page.tsx, signup/page.tsx
│   ├── (client)/
│   │   ├── layout.tsx                        # "use client" wrapper using AppShell
│   │   └── portal/ (page, invoices, tickets) # 3 Client Portal pages
│   ├── (staff)/
│   │   ├── layout.tsx                        # RSC wrapper using StaffGuard + StaffSidebar + StaffHeader
│   │   ├── dashboard/                        # Command Center (900 lines)
│   │   ├── vault/                            # page.tsx (67) + credentials-tab.tsx (2,582)
│   │   ├── notes/                            # page.tsx (8,730) + collaboration.ts (247)
│   │   ├── team/, attendance/, leave/        # People modules (attendance: 1,901; leave: 1,051)
│   │   ├── domains/, reminders/              # Active Domain Tracker & Reminders
│   │   ├── leads/, clients/, crm/agreements/ # Sales modules (clients: 1,187; agreements: 812)
│   │   ├── projects/, tasks/                 # Delivery modules (Kanban via @dnd-kit/core)
│   │   ├── finance/                          # quotes, invoices, transactions, reports + orphan expenses
│   │   ├── payroll/                          # New salary_sheets payroll module
│   │   ├── settings/                         # Profile, RBAC Users/Roles, Branding, Webhooks, Workspace (1,296)
│   │   ├── infrastructure/                   # Active generator/ (3,078) + orphans: page, domains, hosting
│   │   ├── accounts/                         # 5 legacy orphan routes: due, expense, income, investment, salary
│   │   └── tickets/                          # Orphan staff support queue (linked only in Cmd+K)
│   ├── api/                                  # 14 Route Handlers (domains, notes, reminders, transcribe, public, vault)
│   └── [app/actions/ DOES NOT EXIST]         # Zero Server Actions in repo
├── components/
│   ├── providers.tsx, loading-skeletons.tsx
│   ├── dashboard/                            # bd-clock-widget.tsx (402), daily-ayat-widget.tsx (282)
│   ├── layout/                               # StaffGuard.tsx, StaffHeader.tsx, StaffSidebar.tsx
│   ├── shell/                                # app-shell.tsx (425, STAFF_GROUPS), placeholder.tsx (dead)
│   └── ui/                                   # 47 shadcn/ui & custom picker primitives (14+ unused)
├── hooks/                                    # use-audio-recorder, use-mobile, use-speech-to-text, use-workspace-settings
├── integrations/supabase/                    # client.ts, client.server.ts, types.ts (1,691), auth-middleware.ts (dead)
├── lib/
│   ├── auth-context.tsx, mock-store.tsx (735), theme-context.tsx, crypto-server.ts, format.ts, utils.ts
│   ├── invoice-pdf.ts (dead shim)
│   ├── data/                                 # quran.json (4.72 MB!), hadiths.json
│   ├── pdf/                                  # engine.ts, invoice.ts, quote.ts, receipt.ts, bulk.ts, types.ts
│   └── tiptap/                               # collapsible-block.tsx, collapsible-heading.tsx (both dead)
└── [Root SQL & clutter]                      # 5 *.sql scripts + git-tracked diff_notes.txt (246 KB), help.txt, plan .md
```

### 2.2 Module Status Matrix

#### Active Staff Navigation Modules (`STAFF_GROUPS` in `components/shell/app-shell.tsx:44-103`)

All 20 items in `STAFF_GROUPS` carry unique `module` keys.

| Module Name | Route | `module` Key | Current Status | Key Notes |
|---|---|---|---|---|
| **Command Center** | `/dashboard` | `dashboard` | **Partially Built (Broken KPIs & Hooks Crash)** | `app/(staff)/dashboard/page.tsx` (900L). Conditional `if (loading) return` (`L82`) precedes 5 `useMemo` hooks (Rules of Hooks crash). Revenue KPIs read empty mock `invoices=[]` with hardcoded fake deltas (`+12.4%`, `+8.1%`). `"New lead"` / `"Create invoice"` buttons (`L447-448`) have no `onClick`. Vault folders inflate `Active Clients` count. Statically bundles 4.72 MB `quran.json`. |
| **Vault** | `/vault` | `vault` | **Production-Ready** | `vault/page.tsx` (67L) + `credentials-tab.tsx` (2,582L). AES-256-CBC encryption, nested folders (stored in `clients` table), per-staff/folder sharing, attachments, audit log drawer. Copy skips audit log when already decrypted (`L718-727`). API lacks `checkIsStaff` guard; `vault_attachments` bucket RLS is overly permissive. |
| **Notes** | `/notes` | `notes` | **Production-Ready (2 Stubs, Extreme Monolith)** | `notes/page.tsx` (8,730L) + `collaboration.ts` (247L). Custom `contentEditable` editor (no TipTap), Yjs Realtime sync, nested folders, voice dictation (`/api/transcribe`), audio notes, vault embeds, multi-tab UI. Stored XSS risk on `editorRef.current.innerHTML = note.content` (`L2616`). Two stubs: `Style options coming soon` (`L5705`) & `Comments feature coming soon` (`L6098`). |
| **Team** | `/team` | `team` | **Production-Ready (RBAC Gap)** | `team/page.tsx` (575L). Backed by Supabase via `useMock()`. Any staff with `team` access sees all `base_salary` values and can add/edit/delete employees (`L68, 106-114`); `super_admin` only gates disable & access dialogs (`L115`). Role dialog hardcodes 3 roles (`L239`, omits `admin` and custom roles). |
| **Attendance** | `/attendance` | `attendance` | **Production-Ready (Functional Bugs)** | `attendance/page.tsx` (1,901L). Live roster, 30-min cooldown, late permissions, holidays, reports + jsPDF export. Bugs: `rangeType` selector (`L883-891`) never updates `startDate`/`endDate`; half-day leave blocks Clock In (`L697-723`); queries `workspace_settings.eq("key", "office_hours")` (`L282`) conflicting with singleton `id=true` schema; 4-query sequential waterfall (`L279-295`). |
| **Leave** | `/leave` | `leave` | **Production-Ready** | `leave/page.tsx` (1,051L). Full/half-day requests, approval workflow, calendar, date-range reports. Minor bugs: `"Total Days"` KPI card (`L329`) displays request count instead of sum of days; `"Excel"` button (`L323`) exports unescaped CSV. Duplicates `employees`/`leaves` fetch already in `useMock()`. |
| **Generator Logs** | `/infrastructure/generator` | `infrastructure_generator` | **Production-Ready (Filter Bug & Monolith)** | `infrastructure/generator/page.tsx` (3,078L). Realtime 4-tab module (Overview/Charts, Run Logs, Refueling, Maintenance, Equipment). Filter toolbar is commented out (`L1230-1267`) while `filteredRunLogs` defaults to current month only (hides past runs). Contains dead `NewRunSheet` (210L) and ~100L embedded DDL SQL in client bundle. Edit/delete buttons lack RBAC checks. |
| **Domain Tracker** | `/domains` | `domain_tracker` | **Production-Ready** | `domains/page.tsx` (720L). Backed by `/api/domains` (`client_domains`) with 1-click renewal, auto-transaction logging, reminder sync. `isAdmin` (`L42`) is unused; uses native `<Input type="date">` (`L640`) and raw `<textarea>` (`L693`). Duplicates legacy `/infrastructure/domains`. |
| **Reminders & Renewals** | `/reminders` | `reminders_renewals` | **Production-Ready** | `reminders/page.tsx` (952L). Backed by `/api/reminders` (`recurring_reminders`) + `.ics` calendar feed + mark-paid rollover. **Hardcodes iCal secret token `cnit_reminders_key_2026` in client & server code (`L110`, `api/reminders/feed/route.ts:11`)**. |
| **Leads Pipeline** | `/leads` | `leads_pipeline` | **Production-Ready** | `leads/page.tsx` (369L). `@dnd-kit/core` Kanban board backed by `leads` table with 1-click Convert to Client (`L228`, non-atomic insert+update). Stage currency totals assume `leads[0]?.currency` (`L139`). |
| **Clients** | `/clients` | `clients` | **Production-Ready** | `clients/page.tsx` (1,187L). 7-tab segmented directory (card/list views), details modal with linked projects, dynamic `+ Create New` selects. Typo `"Injaazh"` (`L299`); encodes `[Billing Model: ...]` inside `notes` text (`L972-979`). Tabs missing Lucide icons. |
| **Agreements** | `/crm/agreements` | `agreements` | **Production-Ready** | `crm/agreements/page.tsx` (812L). Contract setup/advance/maintenance terms & custom installments. Has 3-query sequential waterfall (`L83-112`), native date inputs (`L639, 682, 749`), and no UI toggle to mark custom installments `"paid"`. |
| **Projects** | `/projects` | `projects` | **Production-Ready** | `projects/page.tsx` (429L). CRUD cards + details modal + progress tracking. Staff scoping by `team_members` is commented out (`L64-65`). Mutations restricted to `super_admin` only (ignores `admin`/`project_manager`). |
| **My Tasks** | `/tasks` | `tasks` | **Production-Ready** | `tasks/page.tsx` (575L). `@dnd-kit/core` Kanban + table view + live timer writing to `time_logs` (no UI to view logged time). Queries all tasks (not filtered to current user despite `"My Tasks"` label). Bare unstyled `<TabsList>` (`L134`). |
| **Quotations** | `/finance/quotes` | `finance_quotes` | **Mock-Backed (Broken)** | `finance/quotes/page.tsx` (163L). Reads `useMock().quotations` (permanently `[]`) and calls no-op `addQuotation = () => {}` (`lib/mock-store.tsx:660, 670`). Form shows `"Quote created"` toast while discarding data. Needs migration to real `quotes` + `quote_items` tables (which already exist in `supabase_schema.sql`). |
| **Invoices** | `/finance/invoices` | `finance_invoices` | **Production-Ready** | `finance/invoices/page.tsx` (537L). Full CRUD against `invoices`/`invoice_items`, mark-paid trigger into `transactions`, single/merged PDF, receipt PDF, ZIP export. Native date inputs (`L496-497`), legacy non-fixed Sheet (`L476`). |
| **Transactions Ledger** | `/finance/transactions` | `finance_transactions` | **Production-Ready** | `finance/transactions/page.tsx` (850L). Unified double-entry ledger (`income`, `expense`, `investment`, `founder_repayment`) + `view_founder_equity`. Hardcodes founder names `"Ismail"` & `"Imtiaz"`. Raw `<table>` (`L454, 570`). `employeeId` state (`L108`) has no form field. |
| **Payroll** | `/payroll` | `payroll` | **Partially Built** | `payroll/page.tsx` (405L). Uses `salary_sheets` with batch generation & mark-paid trigger. **`Slip` button is a stub** (`L249`: `toast.info("PDF Payslip slip download — Phase 3")`). `Mark Paid` (`L245`) fires success toast without awaiting update. Uses `<Input type="month">` (`L162`). |
| **Financial Reports** | `/finance/reports` | `finance_reports` | **Production-Ready** | `finance/reports/page.tsx` (423L). Queries `view_monthly_pnl`, `view_client_dues`, `view_founder_equity`, and `get_expense_breakdown` RPC concurrently. Assumes BDT currency on dues/expense displays; uses native date inputs (`L304, 314`) and raw `<table>` (`L396`). |
| **Settings** | `/settings` | `settings` | **Production-Ready (RBAC Bugs)** | `settings/page.tsx` (1,296L). Profile, Access Control (Users & Roles), Branding, Ticket Webhooks, Workspace config. **`user_permissions` revocation does not override role permissions** (`auth-context.tsx:113`); **`WorkspacePanel` (`L80-82`) is exposed to all staff**; non-atomic `DELETE`+`INSERT` on `role_permissions` (`L702-714`); hand-rolled sub-tabs (`L546-572`). |

#### Unlisted / Orphan / Legacy-Duplicate Staff Routes (10 Routes — ALL Bypass `StaffGuard`)

None of these routes appear in `STAFF_GROUPS`, so `StaffGuard.tsx:40-48, 58-64` fails to find a `matchingItem` and lets **any staff user access them directly by URL**.

| Module Name | Route | `module` Key | Current Status | Key Notes |
|---|---|---|---|---|
| **Accounts: Due** | `/accounts/due` | *(None — Unlisted)* | **Legacy-Duplicate** | `accounts/due/page.tsx` (114L). Unpaid `invoices` view; overlaps `/finance/invoices` & `/finance/reports`. |
| **Accounts: Expense** | `/accounts/expense` | *(None — Unlisted)* | **Legacy-Duplicate** | `accounts/expense/page.tsx` (201L). Queries legacy `expense_entries` table (disconnected from `transactions` ledger!). Native date input (`L172`). |
| **Accounts: Income** | `/accounts/income` | *(None — Unlisted)* | **Legacy-Duplicate** | `accounts/income/page.tsx` (177L). Queries legacy `income_entries` table (disconnected from `transactions`). Native date input (`L143`). |
| **Accounts: Investment** | `/accounts/investment` | *(None — Unlisted)* | **Legacy-Duplicate** | `accounts/investment/page.tsx` (137L). Queries legacy `investments` table (disconnected from `transactions` / `view_founder_equity`). Native date input (`L114`). |
| **Accounts: Salary** | `/accounts/salary` | *(None — Unlisted)* | **Legacy-Duplicate** | `accounts/salary/page.tsx` (203L). Queries legacy `salary_sheet` (singular!) JSONB payouts table (conflicts with `/payroll`'s `salary_sheets`). |
| **Finance: Expenses** | `/finance/expenses` | *(None — Unlisted)* | **Mock-Backed (Broken) / Legacy** | `finance/expenses/page.tsx` (151L). Reads empty `useMock().expenses` (`[]`) and calls no-op `addExpense = () => {}`. Superseded by `/finance/transactions`. |
| **Infrastructure Hub** | `/infrastructure` | *(None — Unlisted)* | **Orphan / Partially Built** | `infrastructure/page.tsx` (210L). Queries legacy `infrastructure_assets` (no edit/delete; missing `is_vault_folder=false` on `clients` query `L41`). Linked from orphan sub-pages. |
| **Infrastructure: Domains** | `/infrastructure/domains` | *(None — Unlisted)* | **Legacy-Duplicate** | `infrastructure/domains/page.tsx` (141L). Read-only view of `infrastructure_assets` (conflicts with active `/domains` reading `client_domains`). |
| **Infrastructure: Hosting** | `/infrastructure/hosting` | *(None — Unlisted)* | **Orphan / Legacy-Duplicate** | `infrastructure/hosting/page.tsx` (144L). Read-only view of `infrastructure_assets` hosting/VPS/SaaS; overlaps `/reminders`. |
| **Support Tickets (Staff)** | `/tickets` | *(None — Unlisted)* | **Orphan / Partially Built** | `tickets/page.tsx` (203L). Linked **only** in `⌘K` Quick Actions (`StaffHeader.tsx:206`). Staff can create/advance status, but **cannot read or reply to `ticket_comments`** (clients can chat in `/portal/tickets`). |

#### Client Portal & Public Auth Routes (6 Routes)

| Module Name | Route | `module` Key | Current Status | Key Notes |
|---|---|---|---|---|
| **Root Redirector** | `/` | *(Public)* | **Partially Built** | `app/page.tsx` (31L). Routes zero-role authenticated users (`!isStaff && !isClient`) to `/dashboard` (`L20-22`). |
| **Login** | `/login` | *(Public)* | **Production-Ready** | `app/login/page.tsx` (161L). Email/password + Google OAuth. Password input missing `placeholder` (`L111`). |
| **Sign Up** | `/signup` | *(Public)* | **Production-Ready (Security Risk)** | `app/signup/page.tsx` (110L). Public registration creates zero-role users who bypass `StaffGuard`. All 3 inputs missing `placeholder` (`L68, 72, 77`). |
| **Portal: My Projects** | `/portal` | *(CLIENT_NAV)* | **Production-Ready** | `app/(client)/portal/page.tsx` (150L). Scoped to `profile.client_id`; uses `Promise.all`. |
| **Portal: Invoices** | `/portal/invoices` | *(CLIENT_NAV)* | **Production-Ready** | `app/(client)/portal/invoices/page.tsx` (200L). Scoped to `profile.client_id`; invoice/receipt PDF download. |
| **Portal: Support** | `/portal/tickets` | *(CLIENT_NAV)* | **Production-Ready** | `app/(client)/portal/tickets/page.tsx` (202L). Scoped to `profile.client_id`; supports `ticket_comments` chat (filters `is_internal=false`). |

---

## 3. Coding Style & Pattern Profile

Use this profile to understand current conventions (and where future features must deviate to satisfy `.agents/rules/cnit.md`):

- **Component & Routing Architecture:** Every page is a single-file `"use client"` component (`app/(staff)/**/page.tsx`) containing inline TypeScript interfaces, helper sub-components (e.g. `New*Sheet`, `Stat`, `Fld`), data fetching, and JSX. Almost no feature-scoped component directories exist (only `vault/credentials-tab.tsx` and `notes/collaboration.ts` are split out).
- **State Management & Data Fetching:**
  - `@tanstack/react-query` is wrapped globally in `components/providers.tsx:21`, but **only `lib/mock-store.tsx` calls `useQuery`/`useMutation`**.
  - Newer pages split into two patterns:
    1. **Direct client Supabase queries** in `useEffect` + `useState` (often `Promise.all()` for loads: `clients`, `finance/invoices`, `finance/transactions`, `finance/reports`, `projects`, `tasks`, `leads`).
    2. **Bearer-JWT REST calls to `app/api/*`** (`vault`, `notes`, `domains`, `reminders`) using a locally duplicated `fetchWithAuth()` wrapper calling `supabase.auth.getSession()`.
  - **Zero Next.js Server Actions (`"use server"`)** exist; `app/actions/` has not been created.
- **Forms & Validation:**
  - `react-hook-form`, `@hookform/resolvers`, and `components/ui/form.tsx` are installed but **have 0 usages**. `zod` is used only in `app/api/public/tickets/route.ts:3`.
  - All UI forms use controlled `useState` objects/scalars, native HTML `required` attributes, a local `function Fld({ label, children })` helper, and `sonner` `toast.error`/`toast.success` feedback.
- **Tables, Sheets & Dialogs:**
  - Tables use shadcn `<Table>` (except 4 raw `<table>` instances in `dashboard`, `finance/reports`, and `finance/transactions`).
  - Create/Edit forms generally live in `<Sheet>` drawers (with mobile-friendly scroll bodies in newer pages); Quick View / Edit / Delete confirmations use `<Dialog>` and `<AlertDialog>` (with legacy browser `confirm()` remaining in `settings/page.tsx:459,642` and `crm/agreements/page.tsx:121`).
- **Notifications & Formatting:**
  - All toast notifications consistently use `sonner` (`<Toaster richColors position="top-right" />`).
  - Date/currency formatting centralizes in `lib/format.ts` (`BD_TIMEZONE = "Asia/Dhaka"`, `toLocalDateString`, `formatCurrency`, `formatDate`, `formatTime`), though several older files still use raw `new Date().toISOString().slice(0, 10)` (UTC drift).
- **PDF & Bulk Exports:**
  - `lib/pdf/{engine,invoice,quote,receipt,bulk,types}.ts` provides dynamically imported jsPDF + `pdf-lib` + `jszip` generation powered by `hooks/use-workspace-settings.ts` (except `attendance/page.tsx:32-33`, which statically imports `jsPDF`/`autoTable`).

---

## 4. Architecture, Compliance & Technical Health Deep-Dive

### 4.1 RSC vs. Client Boundaries & Broken Server Auth
- **36/36 `page.tsx` files** and **`app/(client)/layout.tsx:1`** use `"use client"`.
- `app/(staff)/layout.tsx` is a Server Component, **but its `getServerUser()` (`lines 9-43`) is effectively broken**: it searches `cookies()` for an `auth-token` cookie and parses it with `JSON.parse()`, whereas `integrations/supabase/client.ts:17` explicitly configures `storage: localStorage` (no `@supabase/ssr` cookie sync exists, and there is no `middleware.ts`/`proxy.ts`). Thus `serverUser` is almost always `null`, leaving auth strictly client-side via `StaffGuard` (causing a 2-second artificial `Preloader` delay on `/dashboard` and `/portal` via `setTimeout(..., 2000)` in `StaffGuard.tsx:22-25` and `app/(client)/layout.tsx:21-24`).

### 4.2 Type Safety & Supabase Schema Drift
- `npx tsc --noEmit` passes (`0` errors), **only because 510 explicit `any` casts bypass strict checking**.
- Top explicit `any` offenders: `lib/mock-store.tsx` (50), `app/api/notes/route.ts` (46), `app/api/notes/folders/route.ts` (38), `app/api/vault/credentials/route.ts` (34), `app/(staff)/attendance/page.tsx` (32), `app/(staff)/settings/page.tsx` (29), `app/(staff)/notes/page.tsx` (26), `app/api/vault/folders/route.ts` (22), `app/(staff)/infrastructure/generator/page.tsx` (22), `app/api/domains/route.ts` (21), `app/(staff)/vault/credentials-tab.tsx` (19), `app/api/reminders/route.ts` (18).
- **25 DB tables/views queried in code are absent from `integrations/supabase/types.ts`:**
  - *Missing Tables (22):* `agreements`, `client_domains`, `credential_access`, `credential_audit_logs`, `credentials`, `custom_roles`, `folder_access`, `generator_maintenance_logs`, `generator_refueling_logs`, `generator_run_logs`, `generators`, `late_permissions`, `note_access`, `note_folder_access`, `note_folders`, `notes`, `recurring_reminders`, `role_permissions`, `salary_sheets`, `transactions`, `user_permissions`, plus debug query `pg_policies`.
  - *Missing Views (3):* `view_client_dues`, `view_founder_equity`, `view_monthly_pnl`.

### 4.3 Database SQL Scripts Audit (`supabase_*.sql`)
Inspected all 5 tracked SQL files: `supabase_schema.sql`, `supabase_performance_optimization.sql`, `supabase_nested_folders.sql`, `supabase_note_assets.sql`, `supabase_vault_attachments.sql`.
- **Good optimizations already applied in `supabase_performance_optimization.sql`:** Added 16 FK indexes across `invoices`, `transactions`, `agreements`, `quotes`, `quote_items`, `invoice_items`, `salary_sheets`, `employees`, `profiles`; updated `is_staff`, `get_client_id`, `has_role` with `STABLE PARALLEL SAFE`; converted `IN (SELECT ...)` RLS policies on `quote_items`, `invoice_items`, `salary_sheets` to `EXISTS`.
- **Remaining Database Issues:**
  1. **Over-permissive Storage RLS (`supabase_vault_attachments.sql:21-36`):** Allows **any authenticated user (including clients)** to `SELECT`, `INSERT`, and **`DELETE`** any object in `vault_attachments` (`USING (bucket_id = 'vault_attachments')`). Similarly, `supabase_note_assets.sql:8-17` makes `note_assets` public and lets any authenticated user upload/read.
  2. **Over-permissive Financial RLS (`supabase_schema.sql:410-482`):** `quotes`, `agreements`, `invoices`, `transactions`, and `salary_sheets` all grant `FOR ALL` to `is_staff(auth.uid())` — any regular staff user can directly read/modify/delete all company financials and all coworkers' salaries via PostgREST, ignoring `role_permissions`/`user_permissions` and the `/payroll` admin UI gate.
  3. **Unsecured Views & `SECURITY DEFINER` RPCs (`supabase_schema.sql:338-393`, `supabase_nested_folders.sql:21-46`):** Views `view_monthly_pnl`, `view_client_dues`, `view_founder_equity` omit `WITH (security_invoker = true)`, bypassing table RLS. `get_expense_breakdown` and `get_folder_breadcrumbs` are `SECURITY DEFINER` **without** `STABLE`, `SET search_path = public`, or internal `is_staff(auth.uid())` authorization checks (any client can invoke `get_expense_breakdown` to read internal agency expenses).
  4. **Missing Indexes:** `notes(folder_id)` was omitted in `supabase_nested_folders.sql` (only `note_folders(parent_id)` was indexed); `transactions(date)` / `transactions(type)` and `created_by`/`recorded_by` FKs lack indexes.
  5. **Hardcoded Domain Data & Untracked Schema Drift:** `supabase_schema.sql:240` hardcodes `CHECK (founder_name IN ('Ismail', 'Imtiaz'))`. Over 20 tables (`credentials`, `notes`, `client_domains`, `recurring_reminders`, `role_permissions`, `user_permissions`, `generators`, etc.) have no migration SQL tracked in version control.

### 4.4 Unused Code, Clutter & Dependencies
- **Unused `package.json` Dependencies (0 references anywhere):** `openai (^6.44.0)`, `flatpickr (^4.6.13)`, `react-flatpickr (^4.0.11)`, `@dnd-kit/sortable (^10.0.0)`, `@dnd-kit/utilities (^3.2.2)`, `@hookform/resolvers (^5.2.2)`.
- **Dead-Code-Only Dependencies (imported solely by unused files):** `@tiptap/core`, `@tiptap/extension-heading`, `@tiptap/pm`, `@tiptap/react` (only imported in unreferenced `lib/tiptap/*`); `react-hook-form`, `vaul`, `react-resizable-panels`, `input-otp` (only imported in unreferenced `components/ui/{form,drawer,resizable,input-otp}.tsx`).
- **Slightly Outdated Pinned Package:** `pdf-lib` pinned at `1.16.0` (exact pin without caret).
- **Unreferenced Dead Source Files:** `components/shell/placeholder.tsx`, `components/ui/date-picker.tsx`, `integrations/supabase/auth-middleware.ts`, `lib/invoice-pdf.ts`, `lib/tiptap/collapsible-block.tsx`, `lib/tiptap/collapsible-heading.tsx`, plus 14+ unused shadcn primitives (`accordion`, `aspect-ratio`, `breadcrumb`, `chart`, `context-menu`, `drawer`, `form`, `hover-card`, `input-otp`, `menubar`, `navigation-menu`, `pagination`, `radio-group`, `resizable`, `slider`, `toggle`, `toggle-group`).
- **Git-Tracked Repository Clutter:** `diff_notes.txt` (246 KB), `help.txt`, and `generator-log-implementation_plan.md` are tracked in git root.

---

## 5. Violations & Technical Debt (Prioritized)

### HIGH Priority (Security, Data Loss, Critical Bugs & Severe Performance)

1. **Unauthenticated Debug & Destructive API Routes Using Service Role (`supabaseAdmin`)**
   - `app/api/vault/test-cols/route.ts:4-23`: Unauthenticated `GET` dumps `employees` table schema and a real employee record bypassing RLS.
   - `app/api/vault/test-policies/route.ts:4-20`: Unauthenticated `GET` probes `pg_policies` / `get_policies` RPC via `supabaseAdmin`.
   - `app/api/public/hooks/cleanup-e2e-tickets/route.ts:16-68`: Unauthenticated `POST` (`CORS: *`) deletes rows from `tickets` & `ticket_comments` via `supabaseAdmin`.
   - `app/api/transcribe/route.ts:3-65`: Unauthenticated `POST` proxies arbitrary audio uploads to Google Gemini using `process.env.GEMINI_API_KEY` (open quota/billing abuse vector).
2. **Hardcoded Calendar Feed Secret Token Exposed in Client & Server Code**
   - `app/api/reminders/feed/route.ts:11` and `app/(staff)/reminders/page.tsx:110`: Static token `"cnit_reminders_key_2026"` committed in source and shipped in browser JS; exposes all recurring bills, providers, costs, and notes publicly.
3. **Stored XSS in Collaborative Notes Editor**
   - `app/(staff)/notes/page.tsx:2616` (`editorRef.current.innerHTML = note.content`) renders raw DB HTML without sanitization; `app/api/notes/route.ts:266, 396` stores raw unsanitized `content`; `sanitizeHtml()` (`notes/page.tsx:183-225`) only runs on paste and has weak `href` protocol validation (`!href.toLowerCase().startsWith("javascript:")`). Because Supabase JWTs live in `localStorage`, XSS enables full account takeover and Vault decryption.
4. **Multiple Critical RBAC & Auth Bypass Flaws**
   - **Zero-role signup bypass:** `app/signup/page.tsx` allows public registration -> `app/page.tsx:20-22` routes 0-role users to `/dashboard` -> `components/layout/StaffGuard.tsx:33-66` only redirects `isClient && !isStaff` and only checks module permissions when `isStaff === true`, letting unprivileged signups enter staff routes.
   - **10 orphan staff routes bypass `StaffGuard`:** `StaffGuard.tsx:40-48, 58-64` ignores routes absent from `STAFF_GROUPS` (`/accounts/*`, `/finance/expenses`, `/infrastructure*`, `/tickets`).
   - **`user_permissions` revocation broken:** `lib/auth-context.tsx:105-114` only unions `is_enabled=true` rows and never subtracts `is_enabled=false` overrides; `app/(staff)/settings/page.tsx:353` uses `.update()` instead of `.upsert()`.
   - **Missing API-layer authorization:** `/api/vault/credentials` (`route.ts:52-440`) and `/api/vault/folders` (`route.ts:38-344`) do not call `checkIsStaff()` (clients can invoke them); **no API route** checks granular `role_permissions`/`user_permissions`.
   - **Vault admin decrypt bug:** `app/api/vault/credentials/decrypt/route.ts:31-55, 104` accepts `isAdmin` in `checkHasFolderAccess()` and never uses it.
   - **Storage & DB RLS escalation:** `supabase_vault_attachments.sql:21-36` allows any authenticated user to read/delete any Vault attachment; `supabase_schema.sql:338-393, 410-482` exposes financial tables (`salary_sheets`, `transactions`) to all staff and views/RPCs (`get_expense_breakdown`, `view_monthly_pnl`, `view_founder_equity`) without `security_invoker` or staff checks.
   - **UI RBAC leaks:** `settings/page.tsx:80-82, 1201-1283` exposes global `WorkspacePanel` to all staff; `team/page.tsx:68, 106-114` exposes all salaries and employee CRUD to non-admins; `StaffHeader.tsx:47, 190-209` exposes restricted routes in `⌘K`.
5. **Silent Permission Wipe on Partial `PUT` in Notes & Vault APIs**
   - `app/api/notes/route.ts:407-429`, `app/api/notes/folders/route.ts:289-311`, `app/api/vault/credentials/route.ts:362-386`: Unconditionally execute `DELETE` on `note_access` / `note_folder_access` / `credential_access` whenever `isCreator || isAdmin`, even if `shared_staff` is omitted from the request payload.
   - Non-atomic `DELETE` + `INSERT` on `role_permissions` in `app/(staff)/settings/page.tsx:702-714` risks wiping a role's permissions on partial failure.
6. **React Rules-of-Hooks Crash & Broken Mock Modules**
   - `app/(staff)/dashboard/page.tsx:82-322`: `if (loading) return <DashboardSkeleton />` precedes 5 `useMemo` calls (`L91, 112, 145, 196, 322`), crashing React when `loading` changes from `true` to `false`.
   - `app/(staff)/finance/quotes/page.tsx` (active sidebar module!), `app/(staff)/finance/expenses/page.tsx`, and `app/(staff)/dashboard/page.tsx:100-101` read permanently empty arrays (`[]`) and no-op mutators (`() => {}`) in `lib/mock-store.tsx:659-674`.
7. **Unauthenticated AES-256-CBC Cipher for Vault Passwords**
   - `lib/crypto-server.ts:3`: Uses `aes-256-cbc` without integrity authentication (HMAC/AEAD) instead of `aes-256-gcm`.
8. **Severe Performance & Bundle Bloat Issues**
   - **4.72 MB JSON bundled into Client JS:** `components/dashboard/daily-ayat-widget.tsx:10` statically imports `lib/data/quran.json` (68,587 lines / 4,720.9 KB) inside a `"use client"` component.
   - **25+ Google Fonts loaded globally on every page:** `app/layout.tsx:72` injects a massive render-blocking `<link>` duplicating `next/font/google` solely for the Notes font picker.
   - **DB writes & N+1 loops inside `GET` endpoints:** `app/api/domains/route.ts:61-109` and `app/api/reminders/route.ts:76-144` run sequential `for`-loop DB queries and `INSERT` notifications during `GET` requests; `app/api/vault/credentials/route.ts:113` and `app/api/notes/route.ts:122` load entire tables (`select("*")`) into Node memory before filtering in JS.
9. **Functional Bugs Impacting Active Workflows**
   - **PDF `৳` currency corruption:** `lib/pdf/engine.ts:166-170, 210` renders `formatCurrency(..., "BDT")` (`৳`) using WinAnsi `helvetica`, garbling BDT currency symbols in exported invoices/quotes/receipts.
   - **Attendance bugs:** `app/(staff)/attendance/page.tsx:282, 372` queries `workspace_settings` by `key="office_hours"` (schema mismatch with `id=true`); `rangeType` selector (`L883-891`) never updates report dates; half-day leave blocks Clock In (`L697-723`); `isLate` (`L165-167`) uses browser-local `getHours()` instead of `Asia/Dhaka`.
   - **Generator Logs historical runs hidden:** `app/(staff)/infrastructure/generator/page.tsx:738-745, 1230-1267` comments out the filter bar while still filtering runs to the current month.
   - **Vault copy audit gap:** `app/(staff)/vault/credentials-tab.tsx:718-727` skips logging `"copy"` events if a password was already revealed.

---

### MEDIUM Priority (Architecture, Monoliths, Waterfalls & Hygiene)

1. **Extreme Monolithic Page Files (11 files > 800 lines):**
   - `app/(staff)/notes/page.tsx` (**8,730L**), `app/(staff)/infrastructure/generator/page.tsx` (**3,078L**), `app/(staff)/vault/credentials-tab.tsx` (**2,582L**), `app/(staff)/attendance/page.tsx` (**1,901L**), `app/(staff)/settings/page.tsx` (**1,296L**), `app/(staff)/clients/page.tsx` (**1,187L**), `app/(staff)/leave/page.tsx` (**1,051L**), `app/(staff)/reminders/page.tsx` (**952L**), `app/(staff)/dashboard/page.tsx` (**900L**), `app/(staff)/finance/transactions/page.tsx` (**850L**), `app/(staff)/crm/agreements/page.tsx` (**812L**).
2. **Zero RSC Pages, Zero Server Actions & Broken `getServerUser()`:**
   - 36/36 `page.tsx` files + `app/(client)/layout.tsx` are `"use client"`; ~25 pages execute direct browser Supabase queries; `app/(staff)/layout.tsx:9-43` fails to read sessions because `integrations/supabase/client.ts:17` uses `localStorage` instead of SSR cookies.
   - `MockProvider` (`components/providers.tsx:24`, `lib/mock-store.tsx:213-379`) eagerly fires up to 8 global Supabase queries on every authenticated route (even Client Portal) and mutates React state (`setCurrentEmployee`) inside a React Query `queryFn` (`L249`).
3. **Sequential `await` Waterfalls (Rule #7 Violations):**
   - **API Routes:** `app/api/notes/route.ts:45-123` (9 sequential queries, hitting `user_roles` 3x), `app/api/notes/folders/route.ts:63-102` (8 sequential queries + recursive single-row `while` loop `L39-54`), `app/api/vault/credentials/route.ts:59-116` (7 sequential queries), `app/api/vault/folders/route.ts:45-89` (6 sequential queries).
   - **Client Pages & Libs:** `app/(staff)/attendance/page.tsx:279-295` (4 independent queries), `app/(staff)/crm/agreements/page.tsx:83-112` (3 independent queries), `lib/auth-context.tsx:80-110` (`user_permissions` delayed behind `user_roles` & `role_permissions`), duplicated 3-hop staff loader (`notes/page.tsx:2310`, `vault/credentials-tab.tsx:435`, `infrastructure/generator/page.tsx:318`), `lib/mock-store.tsx:392-399` (`notifyAdmins` sequential `for..of await`), `vault/page.tsx:29-44` -> `credentials-tab.tsx:377` mount waterfall, `lib/pdf/bulk.ts:17-23, 36-40`.
4. **Severe Supabase Type Drift & 510 Explicit `any` Usages:**
   - 25 active DB tables/views missing from `integrations/supabase/types.ts`; 20+ tables lack tracked SQL migration scripts; `notes/page.tsx` and `generator/page.tsx` resort to `supabase as any` / `from("..." as any)`.
   - Vault folders are stored in the CRM `clients` table (`is_vault_folder: true`), causing cross-module leakage (e.g., `lib/mock-store.tsx:353` and `infrastructure/page.tsx:41` omit `.eq("is_vault_folder", false)`).
5. **Widespread Duplication & Dead Code:**
   - `components/shell/app-shell.tsx` duplicates `StaffSidebar.tsx` + `StaffHeader.tsx` (~300 lines).
   - `getAuthUser` / `checkIsStaff` / `checkIsSuperAdmin` copy-pasted across 9 API route files; `fetchWithAuth` copy-pasted across 5 pages (each redundantly awaiting `getSession()`).
   - 10 legacy/orphan staff routes duplicate active modules (`/accounts/*`, `/infrastructure*`, `/finance/expenses`).
   - Unimplemented stubs: `dashboard/page.tsx:447-448` (dead buttons), `payroll/page.tsx:249` (Phase 3 PDF stub), `notes/page.tsx:5705, 6098` (coming soon toasts), `tickets/page.tsx` (no staff comment UI), `projects/page.tsx:64-65` (disabled team scoping).
   - 6 completely unused packages + 8 dead-code-only packages in `package.json`; 20+ dead source files (`placeholder.tsx`, `lib/tiptap/*`, `auth-middleware.ts`, `date-picker.tsx`, unused shadcn primitives); tracked clutter (`diff_notes.txt`, `help.txt`).
   - Static `jsPDF`/`autoTable` import in `app/(staff)/attendance/page.tsx:32-33` inflates Attendance JS bundle.

---

### LOW Priority (UI/UX & Design System Compliance)

1. **Native Date/Time Inputs Instead of `<FlatDatePicker>` / `<FlatTimePicker>` (21 Violations):**
   - **16 `<Input type="date">`:** `accounts/expense:172`, `accounts/income:143`, `accounts/investment:114`, `crm/agreements:639,682,749`, `domains:640`, `finance/expenses:129`, `finance/invoices:496,497`, `finance/quotes:145,146`, `finance/reports:304,314`.
   - **4 `<Input type="time">`:** `attendance/page.tsx:1341,1348,1519,1528`.
   - **1 `<Input type="month">`:** `payroll/page.tsx:162`.
2. **Raw HTML Elements Instead of `shadcn/ui`:**
   - Raw `<textarea>` in `domains/page.tsx:693`; raw `<input>` in `reminders/page.tsx:560,919`; raw `<table>` in `dashboard/page.tsx:621`, `finance/reports/page.tsx:396`, `finance/transactions/page.tsx:454,570`; raw `<button>` tabs/controls in `settings/page.tsx:547,560`, `attendance/page.tsx:1189,1199,1655`, `leave/page.tsx:949,959`, `tickets/page.tsx:135`, `accounts/expense/page.tsx:84`. Native `confirm()` in `settings/page.tsx:459,642` and `crm/agreements/page.tsx:121`.
3. **Sheet Drawer Layout Non-Compliance:**
   - **9 legacy form sheets** completely omit the fixed-header / flex-form / scrollable-body / fixed-footer / `w-full` submit layout (`portal/tickets:186`, `accounts/{expense,income,investment}`, `finance/{expenses,invoices,quotes}`, `tickets:169`, `generator:2461`).
   - **4 generator sheets** (`generator:2366,2649,2840,3002`) use non-standard `p-6` header/footer without `<SheetFooter>`.
   - **12 of 13 modern sheets** omit `pt-3` on the scrollable body (only `clients/page.tsx:1019` complies with `p-6 pt-3`).
   - **Crowded `grid-cols-3+` form rows:** `crm/agreements:653,723`, `finance/invoices:495`, `attendance:1498-1525`.
   - **117 form `<Input>`/`<Textarea>` fields across 20 files** lack `placeholder` attributes (including `login:111`, `signup:68,72,77`, `leads`, `projects`, `tasks`, `payroll`, `team`, `settings`, `generator` edit modal).
4. **Tabs Styling Non-Compliance:**
   - `tasks/page.tsx:134` uses bare unstyled `<TabsList>`.
   - `settings/page.tsx:546-572` uses a custom raw `<div>`/`<button>` switcher instead of `<TabsList>`.
   - `clients/page.tsx:264-307` omits Lucide icons & `gap-2` on all 7 triggers (plus `"Injaazh"` typo at `L299`).
   - `vault/credentials-tab.tsx:1987-2011` sets `md:grid-cols-1` in read-only mode while rendering 2 children, stacking them vertically.
   - `attendance`, `generator`, `settings`, `leave`, `transactions` omit `bg-transparent border-none` on the scroll wrapper (and `transition-all` on triggers in `attendance`, `generator`, `settings`).
5. **Compact Modal Spacing (`p-4`/`p-5`, `space-y-2.5`/`space-y-3`) Violations:**
   - Root cause: `components/ui/dialog.tsx:41` and `components/ui/alert-dialog.tsx:37` default to `p-6 gap-4`, affecting 33+ modals.
   - Explicit `p-6`/`p-8` and `space-y-4+` overrides in `generator:1842,1864,1920,1998`, `notes:7453,7537,7604,8236`, `attendance:1544`, `leave:603`. Only 2 modals (`vault/credentials-tab.tsx:1943`, `attendance/page.tsx:1615`) strictly comply.
6. **Card & Table Wrapper Inconsistencies:**
   - Only **2 of 31 tables** (`clients/page.tsx:492`, `reminders/page.tsx:636`) use the required `<Card className="bg-card/45 border-border/50 shadow-sm overflow-hidden">`.
   - Many pages use bare opaque `<Card>` or `border-none shadow-md`; `clients:343`, `projects:101`, `team:92`, `notes:8510` use `hover:shadow-elegant` instead of `hover:shadow-lg hover:-translate-y-0.5`.
7. **Dynamic Select `"+ Create New..."` & Formatting Minor Drift:**
   - `finance/transactions:686,706` uses `.replace("_", " ")` (first underscore only); `team:407` and `vault/credentials-tab:830` skip snake_case slugification.
   - `infrastructure/generator:1411,1420-1421` formats currency manually instead of `formatCurrency()`; several files use UTC `.toISOString().slice(0, 10)` instead of `toLocalDateString()`.

---

## 6. Recommended Next Steps (Top 5 Priorities Before New Feature Development)

1. **Immediate Security & Access-Control Hardening (P0 — Do First)**
   - Delete `app/api/vault/test-cols`, `app/api/vault/test-policies`, and `app/api/public/hooks/cleanup-e2e-tickets`; add JWT + staff authentication to `app/api/transcribe`; move the `/api/reminders/feed` token to an environment/DB secret; sanitize `note.content` on save and render with DOMPurify.
   - Fix `StaffGuard.tsx` (block zero-role users and deny-by-default any staff route missing from a centralized route-permission registry), fix `user_permissions` revocation in `lib/auth-context.tsx` + `settings/page.tsx`, gate `WorkspacePanel` & `team` mutations, filter `⌘K` by `canAccess()`, add `checkIsStaff` + module checks to `app/api/*`, and prepare a non-destructive SQL security migration to tighten `vault_attachments` storage RLS, add `security_invoker = true` to views, secure `get_expense_breakdown`/`get_folder_breadcrumbs`, and restrict `salary_sheets`/`transactions` RLS beyond generic `is_staff`.
2. **Fix Active User-Facing Bugs & Broken Modules (P0/P1)**
   - Fix the `useMemo`-after-early-return crash in `app/(staff)/dashboard/page.tsx:82`, wire real `invoices`/`leads` data & button handlers, and filter `is_vault_folder=false` on clients.
   - Migrate `/finance/quotes` from dead `useMock()` no-ops to real `quotes`/`quote_items` tables; fix the `৳` glyph bug in `lib/pdf/engine.ts`; fix Attendance's `rangeType`, half-day clock-in, and `workspace_settings` mismatch; prevent partial `PUT` calls on `/api/notes*` & `/api/vault/credentials` from wiping `*_access` tables.
3. **Eliminate Critical Performance Bottlenecks & Sequential Waterfalls (P1)**
   - Remove static `quran.json` (4.72 MB) import from `DailyAyatWidget` (serve today's single verse from an API route or Server Component) and remove the 25-font global `<link>` in `app/layout.tsx:72` (lazy-load editor fonts only inside `/notes`).
   - Refactor `app/api/{notes,notes/folders,vault/credentials,vault/folders}` and `attendance`, `crm/agreements`, `lib/auth-context.tsx` to use `Promise.all()`, extract shared server auth middleware (`lib/api-auth.ts`), move domain/reminder expiry notifications out of `GET` handlers, and stop eagerly fetching 8 global queries in `MockProvider`.
4. **Regenerate Supabase Types, Sync Schema Migrations & Decommission Legacy Routes (P1/P2)**
   - Regenerate `integrations/supabase/types.ts` from the live Supabase schema so all 25 missing tables/views are typed, then systematically eliminate `as any` casts; add missing indexes (`notes(folder_id)`, `transactions(date, type)`).
   - Audit with stakeholders and archive/redirect the 10 legacy orphan routes (`/accounts/*`, `/finance/expenses`, `/infrastructure`, `/infrastructure/domains`, `/infrastructure/hosting`) and either promote `/tickets` into `STAFF_GROUPS` with comment-reply UI or remove it from `⌘K`. Remove tracked clutter (`diff_notes.txt`, `help.txt`), dead files (`lib/tiptap/*`, `placeholder.tsx`, `date-picker.tsx`), and unused npm dependencies.
5. **Modularize Monoliths & Standardize UI Primitives (P2)**
   - Before touching Notes (`8,730L`), Generator Logs (`3,078L`), Vault (`2,582L`), or Attendance (`1,901L`), split them into focused feature sub-components and establish an `app/actions/` + `@supabase/ssr` Server Component/Server Action pattern for all new features.
   - Fix compact spacing once at the root in `components/ui/dialog.tsx` & `alert-dialog.tsx`, replace the 21 native date/time inputs with `<FlatDatePicker>`/`<FlatTimePicker>`, standardize the 9 legacy form `<Sheet>`s + `p-6 pt-3` padding + `placeholder`s, and align `tasks`/`settings`/`clients` tabs and table wrappers with `.agents/rules/cnit.md`.
