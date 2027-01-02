# Visual Parity Pass — Batch 5 (Final Batch & Production Build Gate)

- **Branch:** `v2-prisma-mysql`
- **Reference Baseline:** `legacy-v1-design` (`v1.0-legacy-design`)
- **Scope:** Domains (`/domains`), Reminders & Renewals (`/reminders`), Projects (`/projects`), Tasks (`/tasks`), Support Tickets (`/tickets`), Settings & RBAC (`/settings`), and Client Portal (`/portal`, `/portal/invoices`, `/portal/tickets`)
- **Verification Gate:** `TYPEGEN_EXIT=0` · `TSC_EXIT=0` · **`npm run build` (`BUILD_EXIT=0`)** (with zero Supabase environment variables)

---

## 1. Executive Summary

Batch 5 completes the **5-batch Visual Parity Pass** across all remaining operational, delivery, settings, and client portal modules. All **17 modified UI components** now match the original `legacy-v1-design` visual language (typography, glassmorphic KPI strips, interactive card grids, drag-and-drop Kanban board, clickable ticket status pills, icon-badged RBAC matrices, and client portal billing/ticket views) while preserving **100% of v2's Prisma, MySQL, Better Auth, Granular RBAC, Unified Billing, Dual-Verification Payments, and Storage Adapter backend**.

Zero backend, database, auth, billing, or API files were modified in this batch, and the full production build (`next build` under Next.js 16.2.4 Turbopack) passed cleanly across all **52 routes** with `NEXT_PUBLIC_SUPABASE_URL` unset (`SUPABASE_URL_SET=False`).

---

## 2. Module-by-Module Visual Parity Summary

### 2.1 Domain Tracker (`/domains`) & Reminders (`/reminders`)
- **Domains ([domains-view.tsx](file:///d:/Running%20Works/05.%20Personal%20Projects/CNIT%20Official%20Website/cnit-webapp/components/ops/domains-view.tsx)):**
  - Restored v1 4-card glassmorphic KPI strip (`p-5`, `text-3xl font-bold`, bordered `h-10 w-10 rounded-xl` blue/emerald/amber/rose icon boxes).
  - Added glassmorphic filter bar (`bg-card/45 backdrop-blur-sm border border-border/40 p-3.5 rounded-2xl`), `Tracked Domains ({count})` table `CardHeader`, uppercase `text-[10px]` headers (`bg-muted/30`), row hover transitions, and `rounded-2xl` atomic Renew dialog.
  - Preserved `renewDomain` transaction, expense ledger integration, and `<AlertDialog>` deletion.
- **Reminders ([reminders-view.tsx](file:///d:/Running%20Works/05.%20Personal%20Projects/CNIT%20Official%20Website/cnit-webapp/components/ops/reminders-view.tsx)):**
  - Restored `shadow-elegant gradient-primary` `Add Reminder` CTA, 4-card `p-5` KPI strip with bordered icon boxes, primary-tinted `Live Calendar Feed Subscription (.ics)` card with `Copied` feedback, pulsing overdue badges, glassmorphic filter bar, and `Scheduled Reminders ({count})` `CardHeader` table.
  - Preserved `/api/reminders/feed-url`, RFC-5545 `.ics` subscription feed, and atomic `completeAndAdvanceReminder`.

### 2.2 Delivery Modules: Projects (`/projects`), Tasks (`/tasks`), Support Tickets (`/tickets`)
- **Projects ([projects-view.tsx](file:///d:/Running%20Works/05.%20Personal%20Projects/CNIT%20Official%20Website/cnit-webapp/components/delivery/projects-view.tsx)):**
  - Restored v1's signature default **3-column Interactive Project Card Grid** (`grid-cols-1 md:grid-cols-2 xl:grid-cols-3`, `hover:shadow-lg hover:-translate-y-0.5 bg-card/65`) alongside a desktop `Cards` / `Table` view switcher.
  - Added v1 **Quick Project Details Dialog** (`p-5 rounded-2xl`) displaying status, relative deadline, mono budget, logged effort, progress bar, assigned team pills, description, and direct `Open Project Tasks Board` CTA.
  - Upgraded header to `text-3xl font-bold`, KPI cards to `p-5` with bordered `h-10 w-10` icon boxes, and table view with `CardHeader` + uppercase headers.
- **Tasks & Time Logs ([tasks-view.tsx](file:///d:/Running%20Works/05.%20Personal%20Projects/CNIT%20Official%20Website/cnit-webapp/components/delivery/tasks-view.tsx), [task-detail-dialog.tsx](file:///d:/Running%20Works/05.%20Personal%20Projects/CNIT%20Official%20Website/cnit-webapp/components/delivery/task-detail-dialog.tsx)):**
  - Restored v1's signature **5-Column Drag-and-Drop Kanban Board** (`@dnd-kit/core`: `To Do`, `In Progress`, `QA Testing`, `Client Review`, `Done` with `border-l-4` stage tones, `<GripVertical />` drag handle, `rotate-2 shadow-elegant` `DragOverlay`, and optimistic `updateTaskStatus`) paired with a `Kanban` / `Table` switcher.
  - Restored v1's **Live Running Timer Banner** (`border-primary/40 bg-primary/5`, pulsing emerald dot, live `tabular-nums` `HH:MM:SS` clock, and `Stop & Log` wired directly to v2's `addTimeLog` Server Action).
  - Upgraded `TaskDetailDialog` to v1's compact `rounded-2xl p-5` layout with 2-column metadata panel, quick Edit/Delete header icons, tag badges, and full v2 Time Log history & manual logging form.
- **Support Tickets ([tickets-view.tsx](file:///d:/Running%20Works/05.%20Personal%20Projects/CNIT%20Official%20Website/cnit-webapp/components/delivery/tickets-view.tsx), [ticket-detail-sheet.tsx](file:///d:/Running%20Works/05.%20Personal%20Projects/CNIT%20Official%20Website/cnit-webapp/components/delivery/ticket-detail-sheet.tsx)):**
  - Restored v1's clickable **6-column Status Filter Pill Grid** (`All`, `Open`, `In Progress`, `Waiting Client`, `Resolved`, `Closed`) with primary active state and large mono counts, plus priority filter and circular `<AlertCircle />` priority icon badges in the `Support Queue` table.
  - Enhanced `TicketDetailSheet` conversation thread with clearly differentiated **Internal Staff Note** bubbles (`bg-amber-500/10 border-dashed border-amber-500/40` + `<Lock />` badge) vs **Public Reply** bubbles (`bg-card/65 border-border/50`), preserving attachment links and `addStaffTicketComment`.

### 2.3 Settings & Granular RBAC (`/settings`)
- **Profile ([profile-tab.tsx](file:///d:/Running%20Works/05.%20Personal%20Projects/CNIT%20Official%20Website/cnit-webapp/components/settings/profile-tab.tsx)):** Restored v1's `h-24 w-24 border-4 border-muted shadow-lg` avatar with primary circular upload trigger (`hover:scale-110`) and `shadow-elegant gradient-primary` save button while preserving `/api/files/upload` (`AVATAR`) and Better Auth password updates.
- **Access Control & Roles Matrix ([access-control-tab.tsx](file:///d:/Running%20Works/05.%20Personal%20Projects/CNIT%20Official%20Website/cnit-webapp/components/settings/access-control-tab.tsx), [roles-matrix-panel.tsx](file:///d:/Running%20Works/05.%20Personal%20Projects/CNIT%20Official%20Website/cnit-webapp/components/settings/roles-matrix-panel.tsx), [user-access-modals.tsx](file:///d:/Running%20Works/05.%20Personal%20Projects/CNIT%20Official%20Website/cnit-webapp/components/settings/user-access-modals.tsx)):**
  - Restored v1's glassmorphic search strip + account counter, `Users List ({count})` table `CardHeader` with uppercase headers, and `shadow-elegant gradient-primary` `New User Account` CTA.
  - Restored actual **Lucide Module Icons** (`h-9 w-9 rounded-xl` active primary / muted badges) inside every card in both **Roles Matrix** (`Allowed` / `Blocked` pills + atomic `updateRolePermissions`) and **User Module Overrides** (`UserPermissionsDialog` with gradient header emblem, 2-column icon card grid, `Granted` / `Revoked` override pills, reset button, and dashed refresh banner).
  - Preserved Staff/Client user provisioning (`createUserAccount`), self-demotion guard, instant session revocation on deactivation, and `<AlertDialog>` custom role deletion.
- **Workspace & Branding ([workspace-branding-tab.tsx](file:///d:/Running%20Works/05.%20Personal%20Projects/CNIT%20Official%20Website/cnit-webapp/components/settings/workspace-branding-tab.tsx)):** Restored `h-20 w-20` logo frame, added a **Live PDF Brand Band Preview** reflecting `primaryColor`, `accentColor`, company name, tagline, currency, and VAT in real time, and preserved `BRANDING` storage uploads.
- **Inbound Webhooks ([webhooks-tab.tsx](file:///d:/Running%20Works/05.%20Personal%20Projects/CNIT%20Official%20Website/cnit-webapp/components/settings/webhooks-tab.tsx)):** Added `Active` / `Paused` status badge, `rounded-2xl` rotation `<AlertDialog>`, and preserved masked/on-demand-reveal/rotatable `ticketWebhookSecret`.

### 2.4 Client Portal (`/portal`, `/portal/invoices`, `/portal/tickets`)
- **Portal Overview ([portal-home-view.tsx](file:///d:/Running%20Works/05.%20Personal%20Projects/CNIT%20Official%20Website/cnit-webapp/components/portal/portal-home-view.tsx)):** Restored v1's `p-5` icon-boxed KPI cards (`h-10 w-10 rounded-xl border`), `shadow-elegant gradient-primary` `Support Desk` CTA, elevated `ClientService` & `SoftwareInstance` license cards, and hover-bordered project progress rows.
- **Portal Invoices & Proof Upload ([portal-invoices-view.tsx](file:///d:/Running%20Works/05.%20Personal%20Projects/CNIT%20Official%20Website/cnit-webapp/components/portal/portal-invoices-view.tsx), [payment-proof-sheet.tsx](file:///d:/Running%20Works/05.%20Personal%20Projects/CNIT%20Official%20Website/cnit-webapp/components/portal/payment-proof-sheet.tsx)):**
  - Upgraded 4-card KPI strip to `p-5` with semantic `h-10 w-10` icon boxes.
  - Added `All Invoices ({count})` `CardHeader`, uppercase `text-[10px]` table headers, clickable rows, and `shadow-elegant gradient-primary` `Submit Proof` CTA.
  - Restored v1's **Financial Summary Totals** (`Total Amount`, `Paid Amount`, `Balance Due`) and direct `Download Invoice PDF`, `Receipt PDF`, and `Submit Payment Proof` actions inside the `rounded-2xl` Invoice Details modal, preserving `PaymentProofSheet` (`/api/files/upload` `PAYMENT_PROOF`).
- **Portal Support Tickets ([portal-tickets-view.tsx](file:///d:/Running%20Works/05.%20Personal%20Projects/CNIT%20Official%20Website/cnit-webapp/components/portal/portal-tickets-view.tsx)):** Upgraded to `text-3xl font-bold`, `shadow-elegant gradient-primary` `Open Support Ticket` CTA, `Your Tickets ({count})` table `CardHeader` with clickable rows, and elevated `rounded-xl` conversation bubbles while preserving `TICKET_ATTACHMENT` uploads and private-note filtering.

---

## 3. Modified File Inventory (Batch 5 Only — Strictly UI-Only)

| # | File | Lines | Scope |
| --- | --- | ---: | --- |
| 1 | [domains-view.tsx](file:///d:/Running%20Works/05.%20Personal%20Projects/CNIT%20Official%20Website/cnit-webapp/components/ops/domains-view.tsx) | 621 | Domain Tracker UI parity |
| 2 | [reminders-view.tsx](file:///d:/Running%20Works/05.%20Personal%20Projects/CNIT%20Official%20Website/cnit-webapp/components/ops/reminders-view.tsx) | 623 | Reminders & `.ics` feed UI parity |
| 3 | [projects-view.tsx](file:///d:/Running%20Works/05.%20Personal%20Projects/CNIT%20Official%20Website/cnit-webapp/components/delivery/projects-view.tsx) | 828 | Projects 3-col Card Grid, Table & Details Dialog |
| 4 | [tasks-view.tsx](file:///d:/Running%20Works/05.%20Personal%20Projects/CNIT%20Official%20Website/cnit-webapp/components/delivery/tasks-view.tsx) | 916 | 5-col Drag-and-Drop Kanban, Live Timer & Table |
| 5 | [task-detail-dialog.tsx](file:///d:/Running%20Works/05.%20Personal%20Projects/CNIT%20Official%20Website/cnit-webapp/components/delivery/task-detail-dialog.tsx) | 309 | Compact v1 Task Details + v2 Time Logs |
| 6 | [tickets-view.tsx](file:///d:/Running%20Works/05.%20Personal%20Projects/CNIT%20Official%20Website/cnit-webapp/components/delivery/tickets-view.tsx) | 635 | Staff Tickets clickable status pills & queue |
| 7 | [ticket-detail-sheet.tsx](file:///d:/Running%20Works/05.%20Personal%20Projects/CNIT%20Official%20Website/cnit-webapp/components/delivery/ticket-detail-sheet.tsx) | 320 | Differentiated Internal vs Public thread bubbles |
| 8 | [profile-tab.tsx](file:///d:/Running%20Works/05.%20Personal%20Projects/CNIT%20Official%20Website/cnit-webapp/components/settings/profile-tab.tsx) | 350 | Avatar badge & Profile save CTA parity |
| 9 | [access-control-tab.tsx](file:///d:/Running%20Works/05.%20Personal%20Projects/CNIT%20Official%20Website/cnit-webapp/components/settings/access-control-tab.tsx) | 348 | Users List CardHeader & glassmorphic search |
| 10 | [user-access-modals.tsx](file:///d:/Running%20Works/05.%20Personal%20Projects/CNIT%20Official%20Website/cnit-webapp/components/settings/user-access-modals.tsx) | 581 | Module icons & 2-col Override Cards dialog |
| 11 | [roles-matrix-panel.tsx](file:///d:/Running%20Works/05.%20Personal%20Projects/CNIT%20Official%20Website/cnit-webapp/components/settings/roles-matrix-panel.tsx) | 363 | Module icon cards & Allowed/Blocked badges |
| 12 | [workspace-branding-tab.tsx](file:///d:/Running%20Works/05.%20Personal%20Projects/CNIT%20Official%20Website/cnit-webapp/components/settings/workspace-branding-tab.tsx) | 521 | Logo frame & Live PDF Brand Band Preview |
| 13 | [webhooks-tab.tsx](file:///d:/Running%20Works/05.%20Personal%20Projects/CNIT%20Official%20Website/cnit-webapp/components/settings/webhooks-tab.tsx) | 268 | Status badge & `rounded-2xl` confirm modal |
| 14 | [portal-home-view.tsx](file:///d:/Running%20Works/05.%20Personal%20Projects/CNIT%20Official%20Website/cnit-webapp/components/portal/portal-home-view.tsx) | 315 | Client Portal overview KPIs & service cards |
| 15 | [portal-invoices-view.tsx](file:///d:/Running%20Works/05.%20Personal%20Projects/CNIT%20Official%20Website/cnit-webapp/components/portal/portal-invoices-view.tsx) | 663 | Client Invoices table, KPIs & totals modal |
| 16 | [payment-proof-sheet.tsx](file:///d:/Running%20Works/05.%20Personal%20Projects/CNIT%20Official%20Website/cnit-webapp/components/portal/payment-proof-sheet.tsx) | 362 | Primary gradient submit CTA parity |
| 17 | [portal-tickets-view.tsx](file:///d:/Running%20Works/05.%20Personal%20Projects/CNIT%20Official%20Website/cnit-webapp/components/portal/portal-tickets-view.tsx) | 607 | Client Tickets `CardHeader` & thread bubbles |

> **Backend Guardrail Verified:** `prisma/`, `lib/`, `app/actions/`, `app/api/`, and `hooks/` had **0** modified files in Batch 5.

---

## 4. Static Compliance & Build Verification

### 4.1 Static Compliance Scan (`components/{ops,delivery,settings,portal}/**/*.tsx` — 28 files)
| Check | Result |
| --- | --- |
| Explicit `any` types (`: any`, `as any`, `<any>`) | **0** |
| Raw HTML `<input>`, `<textarea>`, `<table>` | **0** |
| Native `type="date\|time\|month\|datetime-local"` inputs | **0** |
| Browser `confirm()` / `window.confirm()` calls | **0** |
| Legacy `@supabase` / `integrations/supabase` imports | **0** |

### 4.2 Type Generation, TypeScript & Production Build Gate
| Verification Step | Result | Details |
| --- | --- | --- |
| `npx next typegen` | **`TYPEGEN_EXIT=0`** | Clean route types generated after fresh `.next` cleanup |
| `npx tsc --noEmit` | **`TSC_EXIT=0`** | Zero TypeScript errors across the entire codebase |
| `npm run build` | **`BUILD_EXIT=0`** | `SUPABASE_URL_SET=False`; compiled in 13.0s, TypeScript 20.5s, 22/22 static pages generated, all **52 App Router pages & API routes** built cleanly |

> **Non-blocking Turbopack NFT note:** `next build` emitted 1 informational warning from `lib/storage/local-disk.ts` (pre-existing Phase 1 local disk path helper via `process.cwd()`). All 52 routes compiled and optimized with exit code `0`.

---

## 5. Production Readiness Status (All 5 Batches Complete)

- **Batch 1:** Global Theme, Shell, Login & Dashboard — **Done**
- **Batch 2:** Vault, Notes & Generator Logs — **Done**
- **Batch 3:** People & HR (`Team`, `Attendance`, `Leave`, `Payroll`) — **Done**
- **Batch 4:** Finance, CRM & Billing Harmonization — **Done**
- **Batch 5:** Domains, Reminders, Delivery (`Projects`, `Tasks`, `Tickets`), Settings & RBAC, Client Portal + `npm run build` — **Done**

The `v2-prisma-mysql` branch is visually aligned with `legacy-v1-design`, 100% decoupled from Supabase, and verified with a clean production build (`BUILD_EXIT=0`) ready for final QA and VPS deployment.
