# CodeNext IT HQ — v2 Phase 2C-1 Modular Billing & Kill-Switch UI Report

**Date:** December 19, 2026  
**Branch:** `v2-prisma-mysql` (building on Phase 1, 2A, 2A.5, and 2B)  
**Scope:** Modular v2 UI for Clients (`/clients`), Services & Installment Plans (`/billing/services`), and Software Licenses & Kill-Switch Control Center (`/billing/licenses`)

---

## 1. Executive Summary

Phase 2C-1 delivers the modular React Server Component + client UI layer for the v2 CRM Clients, Unified Billing Services/Installments, and Software Licenses/Kill-Switch modules, replacing the legacy 1,187-line Supabase monolith in `app/(staff)/clients/page.tsx` and launching the two new v2 billing routes.

### Key Compliance & Verification Results
- **Type Check (`npx next typegen && npx tsc --noEmit`):** **Passed (0 errors)** across the entire codebase.
- **Zero `any` Types:** **0** explicit `any` occurrences across all **18** created/modified files.
- **Zero Native Date Inputs:** **0** `<input type="date">` elements — every date field uses `<FlatDatePicker>` from `@/components/ui/flat-date-picker`.
- **Zero Browser `confirm()` Calls:** All destructive/confirmable actions use `shadcn/ui` `<AlertDialog>`.
- **Thin RSC Pages & Modular Components:** All 3 `page.tsx` files are **22–53 lines**; all view, list, and dialog sub-components are **113–381 lines** (`service-form-sheet.tsx` is 480 lines covering Recurring + Installment + One-Time create/edit modes with dynamic category creation).
- **Responsive Design:** Every module renders a clean desktop `<Table>` (`hidden md:block`) paired with a stacked mobile card layout (`md:hidden space-y-3`) and responsive scrollable `TabsList` with Lucide icons.

---

## 2. File Inventory & Line Counts (18 Files)

### 2.1 Clients v2 (`/clients`)
| File | Lines | Purpose |
|---|---|---|
| `app/actions/clients.ts` | 448 | Enhanced `listClients()` with concurrent `prisma.invoice.groupBy` via `Promise.all()` to supply `totalInvoiced`, `totalPaid`, and `totalDue` per client |
| `app/(staff)/clients/page.tsx` | 22 | Thin RSC enforcing `requireModule("clients")` and hydrating `<ClientsView>` (replaces legacy 1,187-line monolith) |
| `components/clients/clients-view.tsx` | 327 | KPI cards (Total Clients, Active, Active Services, Outstanding Due), status filter tabs (`All / Active / Inactive / Archived`), search, desktop Table/Card toggle, `<AlertDialog>` archive flow |
| `components/clients/client-list.tsx` | 243 | Responsive desktop `<Table>` / card grid + dedicated mobile stacked card view |
| `components/clients/client-form-sheet.tsx` | 354 | Fixed-header/footer Add & Edit `<Sheet>` with realistic placeholders and dynamic `+ Create New Category...` option |
| `components/clients/client-detail-dialog.tsx` | 371 | Compact `p-5` detail modal displaying contact info, financial totals (`Invoiced / Paid / Due`), linked `ClientService` list, recent invoices, quick navigation links, and archive `<AlertDialog>` |

### 2.2 Services & Installment Plans (`/billing/services`)
| File | Lines | Purpose |
|---|---|---|
| `app/(staff)/billing/services/page.tsx` | 36 | Thin RSC enforcing `requireModule("billing_services")`, concurrently fetching services and active clients via `Promise.all()` |
| `components/billing/services-view.tsx` | 329 | KPI summary cards (Active Services, normalized MRR, Pending Installments, Auto-Suspend Guarded), responsive filter tabs (`All / Recurring / Installments / One-Time`), search, and `<AlertDialog>` confirmation for **Generate Invoice Now** |
| `components/billing/services-list.tsx` | 259 | Desktop `<Table>` + mobile cards showing Client, Service & Type, Billing Cycle/Model badge, Amount (`formatCurrency`), Next Billing Date or Installment progress (`X/Y Paid`), Grace Days, and clickable License Status badge |
| `components/billing/service-form-sheet.tsx` | 480 | Fixed-header/footer Create & Edit `<Sheet>` using `<FlatDatePicker>`, `<Switch>` for `autoSuspendEnabled`, conditional recurring cycle/next-date fields, and dynamic `+ Create New Type...` |
| `components/billing/installment-schedule-builder.tsx` | 177 | Dynamic `DATE` / `MILESTONE` installment row builder with `<FlatDatePicker>` and live contract-total diff badge |
| `components/billing/installments-drawer.tsx` | 305 | Slide-over schedule timeline (`PENDING / INVOICED / PAID / CANCELLED`) with 1-click **Generate Milestone Invoice** (`generateInstallmentInvoiceNow`) and inline Add Installment form |

### 2.3 Software Licenses & Kill-Switch Control Center (`/billing/licenses`)
| File | Lines | Purpose |
|---|---|---|
| `app/(staff)/billing/licenses/page.tsx` | 53 | Thin RSC enforcing `requireModule("billing_licenses")`, concurrently fetching `SoftwareInstance` list and eligible unlinked `ClientService` rows via `Promise.all()` |
| `components/billing/licenses-view.tsx` | 381 | Semantic `ACTIVE` (emerald) / `WARNING` (amber) / `GRACE` (orange) / `SUSPENDED` (red) KPI cards, filter tabs (`All / Active / Warning & Grace / Suspended`), Sync Status Now, Rotate Key `<AlertDialog>`, and Integration Guide `<Dialog>` |
| `components/billing/licenses-list.tsx` | 293 | Desktop `<Table>` + mobile cards displaying App Name & Domain, Client/Service, Key Prefix (`CNIT-XXXX...`), Live Status + Manual Override badges, Due Amount, and Last Ping Heartbeat (`lastPingAt` + `appVersion`) |
| `components/billing/license-form-sheet.tsx` | 297 | Fixed-header/footer Provision & Configure `<Sheet>` (unlinked service selector, app name/domain, auto-suspend toggle, grace days, unlock webhook URL & signing secret, custom lock screen message) |
| `components/billing/license-key-reveal-dialog.tsx` | 113 | High-visibility one-time plaintext `rawKey` reveal `<Dialog>` triggered immediately on provision/rotation with 1-click Copy and explicit SHA-256 non-recoverability warning |
| `components/billing/grace-override-dialog.tsx` | 178 | Compact `<Dialog>` with 1-click `+3 / +7 / +14 Days` Asia/Dhaka presets, custom `<FlatDatePicker>`, required reason input, and Clear Active Override action |

---

## 3. Design System & Rule Compliance Summary

- **Cards & Tables:** Container cards use `bg-card/45 border-border/50 shadow-sm`; interactive mobile/grid cards use `group overflow-hidden transition-all duration-300 hover:shadow-lg hover:-translate-y-0.5 bg-card/65 border border-border/50`.
- **Form Drawers (`<Sheet>`):** Fixed header (`py-3 px-6 border-b border-border/40 shrink-0`), `<form className="flex flex-col flex-1 min-h-0">`, scrollable body (`flex-1 overflow-y-auto p-6 pt-3 space-y-4`), fixed footer (`py-3 px-6 border-t border-border shrink-0 bg-card/50`) with full-width submit button (`w-full`), and `grid-cols-1`/`grid-cols-2` input layouts.
- **Tabs:** Responsive transparent overflow wrappers with dynamic `md:grid-cols-4` matching the exact rendered trigger count and Lucide icons on every trigger.
- **Locale & Currency:** All monetary figures use `formatCurrency()` (`৳` with Noto Sans Bengali fallback); all dates/timestamps use `formatDate()` / `formatDateTime()` (`Asia/Dhaka`).

---

## 4. Ready to Test & Next Step (Phase 2C-2)

You can now test the full end-to-end flow locally in your browser:
1. `http://localhost:3000/clients` — Create a client and inspect its detail modal.
2. `http://localhost:3000/billing/services` — Attach a Recurring subscription or Installment plan and trigger a 1-click invoice.
3. `http://localhost:3000/billing/licenses` — Provision a software license, copy the one-time key, test Grace Override presets, and check the Integration Guide.

Next up: **Phase 2C-2** — Invoices v2 (`/finance/invoices` + Pending Payment Proof Verification Queue + PDF export) and Client Portal (`/portal/invoices` payment proof upload).
