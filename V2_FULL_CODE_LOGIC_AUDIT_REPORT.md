# CodeNext IT HQ v2 — Full Read-Only Code, Logic, Security & Progress Audit

- **Audit Date:** 2026-12-29
- **Branch / HEAD:** `v2-prisma-mysql` @ `ebe21ef` (`today all issue fix`)
- **Mode:** Strictly **Read-Only** (zero source, schema, CSS, config, asset, or DB mutations executed)
- **Scope:** Full repository (`prisma/schema.prisma`, `lib/`, `app/actions/`, `app/api/`, `app/(staff)/`, `app/(client)/`, `app/login/`, `app/signup/`, `app/verify/`, `components/`, `hooks/`, `next.config.ts`, `.agents/rules/cnit.md`, `package.json`)

---

## Executive Verdict

> **NO-GO for Production Cutover / New Feature Sprint until P0 (6 items) and key P1 items are resolved.**  
> **Overall Codebase Maturity:** ~**86%** (strong Prisma + Better Auth + RSC foundation, zero legacy Supabase/mock runtime residue, `prisma validate` / `next typegen` / `tsc --noEmit` all exit `0`, crisp v1 visual parity + `/login` Command Deck). However, recent rapid feature additions (Project Hub, Invoice/Quote A4 Studio, Emergency Alerts, and deletion of `/tickets`, `/leads`, `/tasks`, `/payroll`) introduced **6 P0 financial/security blockers** and several high-priority logic bugs that should be cleaned up first.

---

## 1. Executive Progress Snapshot & Module Health Matrix

### 1.1 Exact Repository Metrics

| Metric | Value | Notes |
| :--- | ---: | :--- |
| Total `app/**/page.tsx` routes | **32** | 25 Staff ERP + 3 Client Portal + 4 Auth/Root/Public |
| Staff ERP routes (`app/(staff)`) | **25** | Includes 6 Studio/Print/Detail dynamic routes |
| Client Portal routes (`app/(client)`) | **3** | `/portal`, `/portal/invoices`, `/portal/tickets` |
| Auth / Root / Public routes | **4** | `/`, `/login`, `/signup`, `/verify/invoice/[id]` |
| API Route Handlers (`app/api/**/route.ts`) | **21** | Auth, Cron, License, Webhooks, Files, Vault, Notes, Ops |
| Server Action modules (`app/actions/*.ts`) | **24** | 23 feature modules + `_result.ts` (**152** exported actions) |
| Prisma models / enums | **55 / 33** | 4 dormant models (`Lead`, `SalarySheet`, `Task`, `TimeLog`) |
| Root `middleware.ts` / `proxy.ts` | **None** | Enforced via SSR layouts, `StaffGuard`, actions, and APIs |
| Scanned source files (`app`, `components`, `hooks`, `lib`) | **289** | `.ts`, `.tsx`, `.mjs`, `.js` |
| `scripts/migrate-from-supabase.ts` | **Present** | Retained cleanly for future VPS cutover |

**Recent commits on `v2-prisma-mysql` (since `97e9010`):**
- `ebe21ef` — `today all issue fix`
- `d68cc46` — `project hub page, chat systeam done, design update`
- `a56dbe5` — `color tool gradient add. emargency notification folting button add`
- `a5c9238` — `some issue fix` (removed `app/(staff)/payroll/*`)
- `a414c52` — `today all issue fix` (removed `app/(staff)/leads/*`, `tasks/*`, `tickets/*`)
- `6e4e83e` — `page design update, invoice page update`
- `213511b` — `feat(invoices): redesign invoices page, compact quick view modal, and add A4 invoice studio`

### 1.2 Module-by-Module Health Matrix

| Module & Route | Completion % | Backend / Prisma Status | UI / Theme Status | Known Gaps / Risks | Verdict |
| :--- | ---: | :--- | :--- | :--- | :--- |
| **Login & Auth** (`/login`, `/signup`, `/api/auth/*`) | 95% | Better Auth (`disableSignUp: true`), HttpOnly cookies | Command Deck HQ violet theme + video backdrop | `cookieCache` 5m window keeps deactivated users alive; no rate limiting | **Needs Minor Fix** |
| **Dashboard** (`/dashboard`) | 85% | Thin RSC (`442` lines — exceeds 120-line target), Prisma aggregates | Full v1 parity (`dashboard-view.tsx`, `1,347` lines) | Mixes `BDT` + `USD` into `*Bdt` KPIs (`P0`); uppercase `"ARCHIVED"` filter | **Needs Attention** |
| **Vault** (`/vault`, `/api/vault/*`) | 82% | Decoupled `VaultFolder`, audited decrypt, `vault.ts` | Full v1 grid & audit sheet | `VAULT_ATTACHMENT` hijacking IDOR (`P1`), `aes-256-cbc` no GCM (`P1`), move/share ACL gaps | **Needs Attention** |
| **Notes** (`/notes`, `/api/notes/*`, `/api/transcribe`) | 80% | `sanitizeNoteHtml` on all read/write paths | Drive/Docs canvas, voice dictation | Unlinked `NOTE_ASSET` readable by all `notes` staff (`P1`), move ACL & `/api/transcribe` DoS (`P1`) | **Needs Attention** |
| **Team** (`/team`) | 85% | `baseSalary` nulled server-side for non-admins | Full v1 card/detail parity | `toggleEmployeeStatus`/`deleteEmployee` do not disable login or revoke sessions (`P1`) | **Needs Attention** |
| **Attendance** (`/attendance`) | 88% | `Asia/Dhaka` `+06:00`, half-day clock-in, 30m cooldown | Full v1 hero & calendar | Weekend check uses `now` vs target date; no `@@unique([employeeId, date])`; late-perm overwrite | **Needs Minor Fix** |
| **Leave** (`/leave`) | 88% | Accurate `0.5` & inclusive day math, CSV injection guard | Full v1 KPI & calendar | Non-admin `teamApprovedCalendar` leaks private `reason` text; no overlap check | **Needs Minor Fix** |
| **Payroll** *(removed route)* | 10% | `SalarySheet` model & `"payroll"` perm exist; **0 actions/routes** | Deleted in `a5c9238` | Seeded module dead in Settings UI; dormant DB table | **Removed / Dormant** |
| **Generator Logs** (`/infrastructure/generator`) | 82% | Active run, refueling, maintenance, delta sync | Full v1 5-tab + Recharts | Concurrent active-run race + `updateRunLog` edits active run (`P1`); mixes fuel+oil & BDT+USD | **Needs Attention** |
| **Domains** (`/domains`, `/api/domains`) | 90% | Atomic `renewDomain` expense posting | Full v1 parity | Client `Feb 29` → `Mar 1` drift; raw `err.message` on API `500` | **Needs Minor Fix** |
| **Reminders + iCal** (`/reminders`, `/api/reminders/*`) | 85% | Constant-time `.ics` feed, atomic advance | Full v1 parity | `one_time` repeat creates duplicate `EXPENSE` rows; global feed secret in query string | **Needs Minor Fix** |
| **Billing Services** (`/billing/services`) | 85% | Recurring + Installment engine, idempotency | Harmonized v1 cards/table | `mrrBdt` mixes `USD`+`BDT` (`P0`); `Jan 31→Feb 28` anchor drift; double-click advance | **Needs Attention** |
| **Software Licenses** (`/billing/licenses`, `/api/v1/license/status`) | 78% | State machine + grace override verified | Harmonized v1 cards/table | Unlock HMAC signs with `webhookSecretHash` + hardcoded fallback (`P1`); SSRF filter weak | **Needs Attention** |
| **Leads** *(removed route)* | 0% | `Lead` model & `"leads_pipeline"` perm exist; **0 actions/routes** | Deleted in `a414c52` | Dormant DB table; confirm intentional removal vs rebuild | **Removed / Dormant** |
| **Clients** (`/clients`, `/clients/[id]`) | 82% | CRUD + detail page added in recent commits | Full v1 cards + detail view | `listClients`/`getClientById` mix `BDT`+`USD` totals (`P0`); stale `Client.ltv` | **Needs Attention** |
| **Agreements** (`/crm/agreements`) | 85% | CRUD + JSON installment milestones | Full v1 parity | Missing `Agreement.currency`; JSON toggle race; missing client/project ownership check | **Needs Minor Fix** |
| **Projects & Project Hub** (`/projects`, `/projects/[id]`) | 75% | Hub chat, reactions, daily tasks, read states, floating chat | Rich UI (`hub-chat-panel.tsx` `1,631` lines) | **No per-project ACL (`P0`)**, `GENERAL` file bypass (`P0`), Bangla giant-emoji bug, 5s full-history polling | **Needs Attention** |
| **Tasks** *(removed route)* | 0% | `Task`/`TimeLog` models exist; **0 actions/routes** | Deleted in `a414c52` | Legacy `tasks`/`time_logs` still aggregated in `projects.ts:116-120` | **Removed / Dormant** |
| **Support Tickets** (`/portal/tickets`, `/api/public/tickets`) | 55% | Client portal & inbound webhook work cleanly | Client portal complete; **Staff `/tickets` deleted (`a414c52`)** | **Zero staff UI to view/reply to tickets (`P1`)**; notifications dead-end to `/dashboard` | **Needs Attention** |
| **Quotations + Studio** (`/finance/quotes`, `/studio`, `/[id]/print`) | 80% | CRUD, A4 Studio, print view, 1-click invoice convert | Rich A4 Studio parity | Numbering race; no status guards on edit/delete; Quote Studio QR points to `/verify/invoice/` | **Needs Minor Fix** |
| **Invoices + Proofs + Studio + Verify** (`/finance/invoices*`, `/verify/invoice/[id]`) | 78% | Atomic settlement, proofs, A4 Studio, public QR verify | Rich A4 Studio (`2,082` lines) | **Double `INCOME` race (`P0`)**, no overpayment/`PAID` guard (`P0`), `recordAdminPayment` non-atomic (`P1`), `DRAFT` shown publicly, `lineTotal: 0.00` legacy rows | **Needs Attention** |
| **Transactions** (`/finance/transactions`) | 82% | Ledger CRUD + dynamic `founderUserId` equity | Full v1 parity | Mixes `BDT`+`USD` in founder equity (`P0`); allows editing/deleting `paymentId`-linked rows (`P1`) | **Needs Attention** |
| **Financial Reports** (`/finance/reports`) | 82% | P&L + dynamic founder equity + Recharts | Full v1 `AreaChart` parity | Mixes `BDT`+`USD` in `totalFounderDueBDT` & PieChart (`P0`) | **Needs Attention** |
| **Settings & RBAC** (`/settings`) | 88% | User/role/override CRUD, branding, webhook secret | Full v1 icon-card matrix | No last-super-admin guard (`P1`); `ALL_MODULE_CATALOG` omits 4 seeded perms; `admin` self-override | **Needs Minor Fix** |
| **Client Portal** (`/portal`, `/portal/invoices`, `/portal/tickets`) | 88% | `requireClientPortal()` + `clientId` isolation verified | Full v1 parity | KPI cards mix `BDT`+`USD` (`P0`); tickets have no staff response view | **Needs Minor Fix** |
| **Notifications & Emergency Alerts** (`NotificationBell`, `EmergencyAlertFab`) | 90% | Per-user scoped, RBAC-gated alert aggregation | Clean header popover + mobile portal | `dispatcher.ts` race + permanent `FAILED` suppression; `isAdmin` bypasses revoked perms on alerts/dashboard | **Needs Minor Fix** |

---

## 2. Architecture, Runtime Hygiene & Rule Compliance (`.agents/rules/cnit.md`)

### 2.1 Static Scan Summary (289 files across `app/`, `components/`, `hooks/`, `lib/`)

| Check | Count | Status | Exact Details / Notes |
| :--- | ---: | :--- | :--- |
| Legacy `@supabase/` or `integrations/supabase` | **0** | PASS | Completely removed from runtime (`package.json` keeps `@supabase/supabase-js` solely for `scripts/migrate-from-supabase.ts`) |
| Legacy `mock-store` / `useMock` / `MockProvider` | **0** | PASS | Completely removed |
| Legacy `lib/api-auth` | **0** | PASS | Completely removed |
| Legacy `@tiptap/` / `yjs` / `y-websocket` | **0** | PASS | Completely removed |
| Explicit `any` (`: any`, `as any`, `<any>`, `any[]`) | **3** | MINOR | Only inside shadcn vendor file `components/ui/chart.tsx:104,105,249` — **0** in all custom/v2 code |
| Native `type="date\|time\|month\|datetime-local"` | **0** | PASS | `<FlatDatePicker>` / `<FlatTimePicker>` used everywhere |
| Browser `confirm()` / `alert()` / `prompt()` | **0** | PASS | `<AlertDialog>` used consistently |
| `TODO` / `FIXME` / `XXX` / `HACK` | **0** | PASS | Clean |
| `console.log(` statements | **0** | PASS | Clean |
| Static `jsPDF` imports in client components | **0** | PASS | `lib/pdf/v2-helpers.ts` dynamically imports `./invoice` & `./receipt`; static imports exist only inside server/helper `lib/pdf/{attendance,engine,invoice,quote,receipt}.ts` |
| Client imports of `quran.json` / `hadiths.json` | **0** | PASS | Loaded exclusively in server-only `lib/daily-inspiration.ts:71,74` |
| `dangerouslySetInnerHTML` | **2** | PASS | Only `app/layout.tsx:76` (static theme init script) and `components/ui/chart.tsx:73` (shadcn chart CSS) |
| Missing `placeholder` on `<Input>` / `<Textarea>` (AST scan) | **1** | MINOR | `components/delivery/hub/hub-chat-panel.tsx:1099` (inline edit `<Textarea>` missing `placeholder`) |

### 2.2 Raw HTML `<input>` / `<textarea>` / `<table>` Audit (23 total hits)

- **Legitimate primitives & special pickers (18):** `components/ui/{input,textarea,table,select,flat-time-picker}.tsx` (5), hidden `<input type="file">` pickers (`hub-chat-panel.tsx:1404`, `hub-tasks-panel.tsx:541,962`, `project-form-sheet.tsx:997`, `invoice-a4-studio.tsx:1869` = 5), `<input type="range">` / `type="color"` sliders & swatches (`project-form-sheet.tsx:784`, `invoice-a4-studio.tsx:1489,1602,1653,1673,1887,1907` = 7), HTML string template in `note-editor-panel.tsx:279` (1).
- **Non-primitive raw controls to migrate to shadcn/ui (5):**
  - `components/invoices/studio/editable-field.tsx:24,68` (`<input type="text">`, `<textarea>`)
  - `components/invoices/studio/invoice-a4-studio.tsx:1664` (`<input type="text">` hex input)
  - `components/invoices/studio/letterhead-invoice-paper.tsx:103,609` (`<input type="number">`, raw `<table>` inside printable A4 canvas — `<table>` may be intentional for print fidelity)

### 2.3 Thin RSC, `"use client"` & Monolithic Files

- **Pages exceeding 120-line thin-RSC target (6):**
  - `app/(staff)/dashboard/page.tsx` (**442** lines — Server Component, heavy aggregation logic)
  - `app/verify/invoice/[id]/page.tsx` (**321** lines — Server Component, could extract view card)
  - `app/(staff)/finance/invoices/[id]/print/page.tsx` (**140** lines)
  - `app/(staff)/finance/quotes/[id]/print/page.tsx` (**137** lines)
  - `app/(staff)/finance/invoices/studio/page.tsx` (**132** lines)
  - `app/(staff)/finance/quotes/studio/page.tsx` (**127** lines)
- **Top-level `"use client"` page:** `app/signup/page.tsx` (40 lines, static invite-only notice — low impact, could be RSC).
- **RSC→Client serialization:** **PASS** — audited pages convert `Prisma.Decimal` → `number` and `Date` → ISO `string` properly.
- **Large files (> 900 lines — P3 refactoring candidates):**
  - `components/invoices/studio/invoice-a4-studio.tsx` (**2,082**)
  - `components/delivery/hub/hub-chat-panel.tsx` (**1,631**)
  - `app/(staff)/dashboard/dashboard-view.tsx` (**1,347**)
  - `components/hr/attendance-view.tsx` (**1,100**)
  - `components/hr/leave-view.tsx` (**1,074**)
  - `components/delivery/hub/hub-tasks-panel.tsx` (**1,069**)
  - `components/delivery/project-form-sheet.tsx` (**1,031**)
  - `components/invoices/studio/letterhead-invoice-paper.tsx` (**1,002**)
  - `app/actions/generator.ts` (**941**), `components/ops/generator-dialogs.tsx` (**939**), `components/notes/notes-workspace.tsx` (**923**), `app/actions/attendance.ts` (**905**), `app/actions/project-hub.ts` (**903**)

---

## 3. Security, Authentication, RBAC & Data Isolation Audit

### 3.1 Verified-Safe Controls
- **Auth Lockout:** `lib/auth.ts:38,49` disable public sign-up (`emailAndPassword` + `google`); cookies set `httpOnly: true`, `sameSite: "lax"`, `secure: isProduction` (`:88-90`).
- **Layouts & `StaffGuard`:** `app/(staff)/layout.tsx` & `app/(client)/layout.tsx` enforce fresh DB `isActive` + role checks; `StaffGuard.tsx` matches longest `STAFF_GROUPS` prefix and denies unknown routes to non-`super_admin`.
- **RBAC Revocation Precedence:** `lib/rbac.ts:90-96` honors explicit `user_permissions` `isEnabled: false` revocations over role grants.
- **100% Route & Action Auth Coverage:** All 25 staff pages, 3 client portal pages, 21 API routes, and 23 action modules invoke `require*` / session checks.
- **Webhook / Cron / Feed Auth:** `daily-billing`, `webhooks/payments/[provider]`, `public/tickets`, and `reminders/feed` all fail closed (`503` when secret unset, `401` on invalid secret) using constant-time `timingSafeStringEqual`.
- **Public Endpoints:** `GET /api/workspace/settings` leaks zero secrets; `GET /api/auth/me` enforces fresh DB `isActive` + `no-store`.
- **Notes XSS Sanitization:** `sanitizeNoteHtml()` executes on **every** note read and write path (`app/api/notes/route.ts:94,149,223`, `app/actions/notes.ts:233,469,538`, `components/notes/note-editor-panel.tsx:136,163,359`).
- **Vault Decrypt & Storage Path Safety:** `GET /api/vault/credentials` omits `encryptedPassword`; `POST /api/vault/credentials/decrypt` audits `VIEWED`/`COPIED`; `local-disk.ts:15-33` blocks null bytes & traversal; `/api/files/[id]` blocks inline SVG/HTML/XML/JS and sends `X-Content-Type-Options: nosniff`.
- **Client Portal Isolation:** Invoices, payment proofs, and portal tickets strictly scope to `ctx.clientId` and strip internal ticket comments (`isInternal: false`).

### 3.2 Key Security Gaps (Details in Section 7)
1. **Project Hub lack of per-project ACL + `GENERAL` file scope bypass (`P0`).**
2. **Cross-user `VAULT_ATTACHMENT` hijacking/re-binding IDOR (`P1`).**
3. **Admin bypass of personal/unfiled vault attachment privacy (`P1`, `app/api/files/[id]/route.ts:68`).**
4. **Unlinked `NOTE_ASSET` files readable by any `notes` staff (`P1`, `app/api/files/[id]/route.ts:110`).**
5. **License unlock webhook signs with `webhookSecretHash` + hardcoded `"cnit-license-unlock"` fallback (`P1`).**
6. **Target folder ACL bypass on Vault/Notes folder moves + non-owner `EDIT` ACL rewrites (`P2`).**
7. **Unauthenticated `aes-256-cbc` vault crypto without GCM/HMAC (`P1`/`P2`).**
8. **Deactivated user `cookieCache` window (up to 5m) & team `toggleEmployeeStatus` not disabling login (`P1`).**
9. **`/api/transcribe` missing `notes` RBAC, size limit, and MIME allowlist (`P1`).**
10. **Empty `next.config.ts` (no security headers) & zero rate limiting globally (`P2`).**
11. **Weak `validateWebhookUrl` SSRF guard (permits `localhost`/`127.0.0.1`/RFC1918) (`P2`).**
12. **Raw internal error messages returned by `_result.ts:28-30`, `/api/domains`, `/api/reminders` (`P1`).**

---

## 4. Core Business Logic & Database Alignment Audit

- **Payment Settlement & Ledger Atomicity (`P0`):** `lib/billing/payment-settlement.ts:45-156` performs check-then-insert on `INCOME` ledger rows without a row lock, `where: { verificationStatus: "PENDING" }`, or `@@unique([paymentId, type])` in `prisma/schema.prisma:549-578`. Concurrent approve/webhook calls can double-post income.
- **Multi-Currency `BDT` + `USD` Mixing (`P0`):** Confirmed in 6 active modules (`dashboard/page.tsx`, `clients.ts`, `services-view.tsx`, `portal-invoices-view.tsx`, `transactions.ts`, `reports.ts`) plus `updateInvoice` allowing currency edits when `paidAmount > 0` (`invoices.ts:584-620`).
- **Overpayment & `PAID` Guards (`P0`):** `recordAdminPayment`, payment webhook, and `submitClientPaymentProof` do not reject already-`PAID` invoices or `paidAmount + amount > totalAmount`.
- **Invoice & Quote Numbering (`P1`):** `orderBy: { number: "desc" }` breaks lexicographically at `>= 10000` and races under concurrency with no `P2002` retry.
- **Recurring Billing & Cron (`P2`):** `Jan 31 -> Feb 28` overwrites `nextBillingDate` permanently (anchor-day drift); repeated manual generation advances future cycles immediately; `final_warning` cron requires exact `daysOverdue === graceDays`.
- **Legacy `invoice_items.lineTotal: 0.00` (`P2`):** `scripts/migration/migrate-finance-delivery.ts:722-727,873-878` migrates `0`/`"0.00"` verbatim instead of falling back to `quantity * unitPrice`, and UI/PDF/Studio render `0.00`.
- **HR & Timezone Logic (`P2`):** `Asia/Dhaka` (`+06:00`), half-day clock-in, 30m clock-out cooldown, `0.5`/inclusive leave days, and CSV formula neutralization are **verified working**. Bugs remain in `isWeekendToday` (`attendance.ts:554`), `requestLatePermission` overwriting approved rows (`attendance.ts:897`), missing `@@unique([employeeId, date])`, and `reason` leaked in `teamApprovedCalendar`.
- **Generator & Ops (`P1`/`P2`):** Active-run start lacks a transaction (`generator.ts:670-686`); `updateRunLog` allows editing active runs (`stoppedAt === null`); `totalFuelCostInRange` mixes mobil oil + fuel and `BDT` + `USD`; `one_time` reminders re-post duplicate expenses on repeat complete (`reminders.ts:86`).
- **Project Hub (`P0`/`P2`):** `isSingleBigEmoji()` (`lib/project-hub.ts:287`) misclassifies short Bangla words (`"হ্যাঁ"`, `"ওকে"`) as giant `text-5xl` emojis; `syncProjectHubState` polls full history every 5s; `URL.createObjectURL` leaks blob URLs.
- **Dynamic `founderUserId` Equity:** **VERIFIED CLEAN** — zero hardcoded founder names across the entire repo (only multi-currency mixing needs fixing).
- **Schema Integrity Notes:**
  - Missing `@@unique([paymentId, type])` on `Transaction` (`prisma/schema.prisma:549-578`).
  - Missing `@@unique([employeeId, date])` on `AttendanceLog` (`prisma/schema.prisma:794-808`).
  - Missing `Agreement.currency` (`prisma/schema.prisma:262-286`); `Client.ltv` never updated.
  - 4 dormant tables (`leads`, `salary_sheets`, `tasks`, `time_logs`) with 0 code refs after `a414c52` / `a5c9238`.
  - Earlier local DB sync left 1 duplicate `0.00` row on `INV-2026-8163` (`invoice_items`) — noted separately (untouched in this read-only audit).

---

## 5. Recent `/login` Command Deck Redesign Verification

Inspected `app/login/page.tsx`, `app/login/login-form.tsx`, `components/auth/*`, and login CSS in `app/globals.css:645-716`:
- **Zero `cyan`/`teal` leftovers:** `LOGIN_CYAN_TEAL=0` across `app/login/` and `components/auth/`.
- **Dual Light/Dark Mode & Persistence:** Single explicit `isDark` source of truth synced to `useTheme()` (`codenext-theme` in `localStorage`) with `mounted` hydration guard — **PASS**.
- **Autofill Overrides:** `.login-glass-input:-webkit-autofill` and `:autofill` defined cleanly for both light and `.dark` / `[data-login-theme="dark"]` (`app/globals.css:646-683`) — **PASS**.
- **Solid CSS Gradients:** `.login-emblem-gradient`, `.login-hq-text-dark`, `.login-hq-text-light`, `.login-cta-gradient`, and `.login-shift-progress-gradient` are defined outside `@layer` (`app/globals.css:686-716`), immune to Turbopack dev-cache drops. *(Minor cleanup: `app/login/login-form.tsx:249` still carries redundant `bg-violet-600 hover:bg-violet-700` classes alongside `login-cta-gradient`.)*
- **Video Backdrop & Scrim:** `public/videos/login-bg.mp4` exists (**4.96 MB**); smooth fade-in on `onCanPlay`/`onLoadedData`, silent fallback to aurora mesh on `onError`, theme-aware scrim overlays, and Pause/Play pauses both video and CSS animations — **PASS**.
- **Compliance:** `0` explicit `any`, `0` raw HTML `<input>`, `0` Supabase imports, `0` client JSON imports.

---

## 6. Read-Only Static & Compiler Checks

| Command | Exit Code | Summary Output |
| :--- | ---: | :--- |
| `npx prisma validate` | **`0`** | `The schema at prisma\schema.prisma is valid` *(Prisma 7 deprecation notice on `package.json#prisma`)* |
| `npx next typegen` | **`0`** | `Types generated successfully` |
| `npx tsc --noEmit` | **`0`** | Zero TypeScript errors across entire repository |
| `git status --short` (before report write) | **`0`** | Completely clean — zero tracked files modified |

---

## 7. Prioritized Findings & Pre-Next-Sprint Action Plan

### P0 — Critical Blockers (Fix Immediately Before Cutover / New Features)
1. **Double `INCOME` Ledger Entry Race:** Add `@@unique([paymentId, type])` to `Transaction` + atomic conditional update (`where: { id, verificationStatus: "PENDING" }`) in `lib/billing/payment-settlement.ts:45-156` (`prisma/schema.prisma:549-578`).
2. **Multi-Currency `BDT` + `USD` Mixing:** Group/filter sums by `currency` (never merge `BDT` + `USD` into `BDT` labels) in `app/(staff)/dashboard/page.tsx:163-186,407-409`, `app/actions/clients.ts:217-230,349-352`, `components/billing/services-view.tsx:100,179`, `components/portal/portal-invoices-view.tsx:84-99`, `app/actions/transactions.ts:156-166,209-225`, and `app/actions/reports.ts:133-143,220-238`.
3. **Currency Mutation on `PARTIAL` Invoices:** Block changing `currency` when `paidAmount > 0` in `app/actions/invoices.ts:584-620`, and assert `payment.currency === invoice.currency` in `lib/billing/payment-settlement.ts:95-100`.
4. **Missing Overpayment & `PAID`-Invoice Guards:** Block settling/submitting payments on `PAID` invoices or when `paidAmount + amount > totalAmount` in `app/actions/payments.ts:99-101,171-173`, `app/api/webhooks/payments/[provider]/route.ts:146-148`, and `lib/billing/payment-settlement.ts:95-115`.
5. **No Per-Project ACL in Projects & Project Hub:** Enforce `project.teamMembers` membership (or `isAdmin`) in `app/actions/project-hub.ts:242-890` and `app/actions/projects.ts:102-374`; restrict `deleteProject` / destructive changes to `admin` / project owner; verify `replyToId` belongs to `projectId`.
6. **Project Hub Attachment Bypass (`scope: "GENERAL"`):** Add a dedicated `PROJECT_ATTACHMENT` (or validate `project_message_attachments` + `projects` module + membership) in `app/api/files/[id]/route.ts:217-219`, `hub-chat-panel.tsx:388`, `hub-tasks-panel.tsx:197,315`, and validate `attachments[].fileId` ownership/scope in `app/actions/project-hub.ts:413-431,783-801`.

### P1 — High-Priority Security & Logic Bugs
7. **Vault Attachment Hijacking IDOR & Admin Privacy Bypass:** Check `uploadedById === userId` and `entityId === null` in `app/actions/vault.ts:536-816` & `app/api/vault/credentials/route.ts:169-185,283-287`; remove `if (access.isAdmin) return true` for personal unfiled vault attachments in `app/api/files/[id]/route.ts:68` and add ancestor-folder traversal.
8. **Note Asset IDOR & Folder Move ACL Bypass:** Fix `if (access.isAdmin || !entityId) return true` in `app/api/files/[id]/route.ts:110` (require `uploadedById === userId` when unlinked + link `entityId` on save); enforce `canAccessNoteFolder(..., "EDIT")` on target parent in `app/actions/notes.ts:355-386`, `app/api/notes/route.ts:213-227`, and `app/api/notes/folders/route.ts:153-180`; validate `audioUrl`/`audioFileId`.
9. **License Unlock Webhook HMAC Bug & Hardcoded Fallback:** Stop signing with `webhookSecretHash` (`lib/billing/license-engine.ts:207-211`) — store encrypted raw secret or env per-instance secret and remove `"cnit-license-unlock"` fallback; persist/retry failed unlock calls.
10. **Non-Atomic `recordAdminPayment` & `rejectClientPayment` Race:** Create payment inside `prisma.$transaction()` in `app/actions/payments.ts:111-126`; use conditional `where: { id, verificationStatus: "PENDING" }` in `rejectClientPayment` (`:269-292`).
11. **Direct Mutation of Payment-Linked Ledger Rows:** Block `updateTransaction` / `deleteTransaction` when `paymentId !== null` (`app/actions/transactions.ts:291-346`).
12. **Payment Webhook Currency & `REJECTED` Replay:** Validate webhook `currency === invoice.currency` and return `409` for `REJECTED` replay (`app/api/webhooks/payments/[provider]/route.ts:24-39,125,161`).
13. **Invoice & Quote Numbering Race:** Replace lexicographical `findFirst desc` with an atomic counter/sequence table + `P2002` retry (`lib/billing/helpers.ts:127-153`, `app/actions/quotes.ts:95-118`, `lib/billing/invoice-engine.ts:185-195`).
14. **Missing Staff Support Tickets UI:** Restore `/tickets` staff page/actions (or remove/reroute `/portal/tickets` + `/api/public/tickets` notifications away from dead-end `"/dashboard"`).
15. **Team Deactivation, Last-Super-Admin & `cookieCache`:** Sync `toggleEmployeeStatus`/`deleteEmployee` (`app/actions/team.ts:343-384`) with `users.isActive = false` + `sessions.deleteMany`; add `activeSuperAdminCount > 1` guard in `settings.ts:501-579`; verify DB `isActive` in `lib/rbac.ts` (or lower `cookieCache.maxAge`); revoke sibling sessions in `changeMyPassword`; block assigning `"client"` role with `clientId: null`; prevent non-SA `admin` self-overrides.
16. **Generator Active-Run Race & Active Edit:** Wrap `startGeneratorRun` (`app/actions/generator.ts:670-686`) in a transaction/lock, reject `existing.stoppedAt === null` in `updateRunLog`, check run overlaps, and use atomic `{ increment }` on `currentHours`.
17. **Vault Crypto Hardening:** Plan non-destructive migration from `aes-256-cbc` + unsalted `SHA-256` (`lib/crypto-server.ts`) to versioned `aes-256-gcm` (or Encrypt-then-MAC) while preserving backward decryption for all 45 migrated credentials.
18. **`/api/transcribe` DoS & RBAC Scope:** Restrict to `requireModule("notes")`, add MIME allowlist + max file size, and pass `GEMINI_API_KEY` via `x-goog-api-key` header instead of URL query string (`app/api/transcribe/route.ts:18-61`).
19. **Raw Error Leakage:** Map Prisma/internal errors to generic messages in `app/actions/_result.ts:28-30`, `app/api/domains/route.ts:32`, and `app/api/reminders/route.ts:33`.
20. **`updateInvoice` Drops `projectId` & Missing Ownership Checks:** Persist `projectId` and verify `project.clientId === clientId` (`app/actions/invoices.ts:391-406,606-620`); sync linked `ProjectInstallment` when lowering total to `paidAmount`.

### P2 — Medium Refinements
- Legacy `invoice_items.lineTotal: 0.00` fallback (`migrate-finance-delivery.ts:722-727`, UI/PDF/Studio readers).
- Quote Studio QR points to `/verify/invoice/<quoteId>` (`invoice-a4-studio.tsx:494-496`); block `DRAFT` invoices on `app/verify/invoice/[id]/page.tsx:82-95`.
- Quote lifecycle status guards (`updateQuote`, `deleteQuote`, `convertQuoteToInvoice` tax-inclusive fallback).
- Recurring billing anchor-day drift (`Jan 31→Feb 28`) & manual advance double-click guard; `daily-billing` `final_warning` range check & `manualOverrideUntil` respect.
- Invoice voiding cleanup for stranded `PENDING` proofs.
- Non-owner `EDIT` collaborators rewriting sharing ACLs on Vault credentials / Note folders; missing `entityId` ownership checks on `/api/files/upload`.
- Security headers in `next.config.ts` + rate limiting on auth/decrypt/webhooks/license/upload.
- SSRF hardening in `lib/billing/helpers.ts:199-212` (`localhost`, `127.0.0.0/8`, RFC1918, IPv6 loopback).
- `app/api/public/tickets/route.ts`: drop `Access-Control-Allow-Origin: *`, harden idempotency to unique column.
- `app/api/reminders/feed/route.ts`: consider per-user revocable token & header/path support; `one_time` reminder repeat guard.
- `lib/project-hub.ts:287`: fix `isSingleBigEmoji()` for short Bangla words (`"হ্যাঁ"`, `"ওকে"`).
- `hub-chat-panel.tsx` / `hub-tasks-panel.tsx`: revoke `URL.createObjectURL`, add missing error toast, enforce post-opt 10 MB check, parallelize uploads, add pagination/cursor to `syncProjectHubState` 5s polling.
- Attendance/Leave: `isWeekendToday` target-date check, `@@unique([employeeId, date])`, prevent overwriting approved `LatePermission`, align dialog min/max (`15–480`), hide `reason` from non-admin `teamApprovedCalendar`.
- Generator: split oil vs fuel cost & currency in `totalFuelCostInRange`.
- `lib/notifications/dispatcher.ts`: atomic claim before send + allow retrying `FAILED` notifications.
- `ALL_MODULE_CATALOG`: decouple from `STAFF_GROUPS` or clean up dormant seeded keys (`payroll`, `leads_pipeline`, `tasks`, `support_tickets`).

### P3 — Low / Technical Debt
- Fix `z.enum(...)` declared before `import { z } from "zod"` in `app/actions/project-hub.ts:6-16`.
- Add missing `z.string().uuid()` checks across `project-hub.ts`, `projects.ts`, `vault.ts`, `notes.ts`, `tickets.ts`, `notifications.ts`, `generator.ts`.
- Remove duplicate full-table `invoices` queries in Studio/Print RSC pages; add `distinct: ["category"]` in `clients/[id]/page.tsx:26-30`; fix `listProjects()` `Asia/Dhaka` date; replace `status: { not: "ARCHIVED" }` casing in `dashboard/page.tsx:141`.
- Wrap `listDueInvoicesForStudio` in `ActionResult` + `try/catch`; paginate `listInvoices`.
- Add `Cache-Control: private, no-store` on sensitive Vault/Notes JSON responses; harden `lib/sanitize-html.ts` allowlist (`contenteditable`, `button`, `svg`).
- Migrate 4 raw `<input>`/`<textarea>` controls in Invoice Studio, add placeholder on `hub-chat-panel.tsx:1099`, clean redundant `bg-violet-600` on `login-form.tsx:249`, and fix 3 `any` types in `components/ui/chart.tsx` if desired.
- Split oversized files (`invoice-a4-studio.tsx` 2,082 lines, `hub-chat-panel.tsx` 1,631 lines, `dashboard-view.tsx` 1,347 lines, `attendance-view.tsx` 1,100 lines, `leave-view.tsx` 1,074 lines, `hub-tasks-panel.tsx` 1,069 lines, `project-form-sheet.tsx` 1,031 lines, `letterhead-invoice-paper.tsx` 1,002 lines).
- Resolve dormant DB models (`Lead`, `SalarySheet`, `Task`, `TimeLog`) — either confirm future roadmap or formally document as deprecated.

---

## Final Go / No-Go Verdict

- **Build & Type Health:** **GREEN** (`prisma validate`, `next typegen`, `tsc --noEmit` all exit `0`; zero legacy runtime residue; clean `/login` redesign).
- **Production Cutover / Next Sprint:** **CONDITIONAL NO-GO** — resolve the **6 P0 blockers** (payment ledger race, multi-currency mixing, partial-invoice currency edit, overpayment/`PAID` guards, Project Hub per-project ACL, and `GENERAL` attachment bypass) plus the **top P1 security/UX gaps** (Vault/Note file IDORs, license unlock HMAC secret, non-atomic admin payment & reject race, team deactivation session sync, missing Staff Tickets UI, and `/api/transcribe` limits) first. Once those land in a single focused hardening sprint, the codebase will be solid and ready for new v2 feature development and VPS deployment.
