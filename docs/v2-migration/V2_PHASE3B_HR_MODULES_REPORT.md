# CodeNext IT HQ v2 — Phase 3B Migration Report (People & HR Modules)

**Branch:** `v2-prisma-mysql`  
**Stack:** Next.js `16.2.4` (App Router RSC) · Prisma `6.19.3` (MySQL `cnit_hq_v2`) · Better Auth `1.7.30` · Dynamic `jsPDF` + `jspdf-autotable` · TypeScript Strict Mode  
**Date:** 2026-12-19  
**Verification Status:** `npx next typegen` + `npx tsc --noEmit` — **0 TypeScript Errors (`TSC_EXIT=0`)**

---

## 1. Executive Summary

Phase 3B migrated all **4 People & HR modules** (`Team`, `Attendance`, `Leave`, `Payroll`) completely off legacy Supabase / `useMock()` onto **thin React Server Components (24–31 lines each)**, **Zod-validated Server Actions (`app/actions/`)**, **real branded dynamic-import PDF generators (`lib/pdf/`)**, and **modular `shadcn/ui` components (`components/hr/`)**, while resolving every HR bug documented in `CODEBASE_AUDIT_REPORT.md`:

1. **Team Directory (`/team`):**
   - **Server-Side Salary RBAC Enforcement:** `listEmployees()` strips `baseSalary` (`null`) on the server for non-admin callers so salary values never enter non-admin network payloads.
   - Admin-gated CRUD (`createEmployee`, `updateEmployee`, `toggleEmployeeStatus`, `deleteEmployee`), Better Auth `User` linking (`userId`), **dynamic multi-role assignment** from the database `Role` table (not hardcoded 3 roles), `+ Create New Department...` pattern, custom `<FlatTimePicker>` schedules, Card/Table view toggle, and `<AlertDialog>` deletion.
2. **Attendance (`/attendance`):**
   - Broke the **1,901-line monolith** into 3 focused client components + 24-line RSC page + Server Actions.
   - **Fixed `Asia/Dhaka` (`+06:00`) Late Evaluation:** All dates, clock-in times, late thresholds, and manual admin punches compute strictly in `Asia/Dhaka` on the server (eliminating browser-local `getHours()` bugs).
   - **Fixed Half-Day Leave Bug:** `clockIn()` blocks ONLY approved **FULL-DAY** leaves and explicitly **allows clock-in** on approved **HALF-DAY** leaves.
   - **Fixed Singleton Office Hours & Waterfall:** Concurrent `Promise.all()` reads `officeStart`, `officeEnd`, and `weekendDay` from singleton `WorkspaceSetting` (`singletonKey: "default"`).
   - **Fixed `rangeType` Selector Bug:** Switching between `Today`, `Last 7 Days`, `This Month`, `Last Month`, and `Custom Range` immediately recalculates dates and fetches fresh records from MySQL.
   - Enforced 30-minute clock-out cooldown with live countdown, late permission requests/approvals, multi-day holiday scheduling, and dynamically imported WinAnsi-safe PDF Attendance export (`lib/pdf/attendance.ts`).
3. **Leave Management (`/leave`):**
   - Broke the **1,051-line monolith** into 2 focused client components + 30-line RSC page + Server Actions.
   - **Fixed `"Total Days"` KPI Bug:** Accurately sums leave duration (`0.5` for half-days, inclusive calendar days for multi-day ranges) instead of counting rows.
   - **Safe RFC-4180 CSV Export:** Properly quotes commas/newlines/double-quotes and neutralizes spreadsheet formula injection (`=`, `+`, `-`, `@`, `\t`, `\r`).
   - Full-day and half-day (`<FlatDatePicker>` + `<FlatTimePicker>`) requests, admin approval/rejection modal with review notes & in-app `Notification` dispatch, and `<AlertDialog>` cancellation.
4. **Payroll (`/payroll`):**
   - Replaced `<Input type="month">` with clean Month + Year `<Select>` pickers.
   - Admin-only idempotent batch `generateMonthlyPayroll`, manual payslip creation, allowance/bonus/deduction adjustments, and **row-level self-read isolation** so non-admin staff see ONLY their own linked `Employee` salary sheets.
   - **Atomic `markSalaryPaid`:** Awaited `prisma.$transaction()` marks `SalarySheet` as `PAID` AND idempotently posts a single `EXPENSE` (`category: "salary"`) entry to `Transaction` ledger (`[Payroll YYYY-MM]` deduplication guard).
   - **Real Branded PDF Payslip (`lib/pdf/payslip.ts`):** Replaced the legacy `"Phase 3"` stub with a full A4 branded payslip using `lib/pdf/engine.ts` and WinAnsi-safe `formatPdfCurrency()`, dynamically imported on click.

---

## 2. File Inventory & Line Counts (19 Files)

### A. Server Actions (`app/actions/`) — 4 Files

| File | Lines | Key Exports |
| :--- | ---: | :--- |
| [`app/actions/team.ts`](file:///d:/Running%20Works/05.%20Personal%20Projects/CNIT%20Official%20Website/cnit-webapp/app/actions/team.ts) | 458 | `listEmployees` (RBAC salary strip), `createEmployee`, `updateEmployee`, `toggleEmployeeStatus`, `deleteEmployee`, `assignEmployeeRoles` |
| [`app/actions/attendance.ts`](file:///d:/Running%20Works/05.%20Personal%20Projects/CNIT%20Official%20Website/cnit-webapp/app/actions/attendance.ts) | 923 | `getAttendanceDashboard`, `clockIn` (BD time + half-day fix), `clockOut` (30m cooldown), `adminUpsertAttendanceLog`, `adminDeleteAttendanceLog`, `requestLatePermission`, `reviewLatePermission`, `createHoliday`, `deleteHoliday` |
| [`app/actions/leave.ts`](file:///d:/Running%20Works/05.%20Personal%20Projects/CNIT%20Official%20Website/cnit-webapp/app/actions/leave.ts) | 371 | `listLeaveRequests` (true day sums), `submitLeaveRequest`, `reviewLeaveRequest`, `cancelLeaveRequest` |
| [`app/actions/payroll.ts`](file:///d:/Running%20Works/05.%20Personal%20Projects/CNIT%20Official%20Website/cnit-webapp/app/actions/payroll.ts) | 558 | `listSalarySheets` (self-read isolation), `generateMonthlyPayroll`, `createManualSalarySheet`, `updateSalarySheet`, atomic `markSalaryPaid`, `deleteSalarySheet` |

### B. Dynamic-Import PDF Generators (`lib/pdf/`) — 2 Files

| File | Lines | Purpose |
| :--- | ---: | :--- |
| [`lib/pdf/payslip.ts`](file:///d:/Running%20Works/05.%20Personal%20Projects/CNIT%20Official%20Website/cnit-webapp/lib/pdf/payslip.ts) | 236 | Branded A4 Salary Payslip PDF using `lib/pdf/engine.ts` and WinAnsi-safe `formatPdfCurrency()` |
| [`lib/pdf/attendance.ts`](file:///d:/Running%20Works/05.%20Personal%20Projects/CNIT%20Official%20Website/cnit-webapp/lib/pdf/attendance.ts) | 78 | Branded A4 Attendance Range Report PDF (dynamically imported on click) |

### C. Thin React Server Component Pages (`app/(staff)/`) — 4 Files (All `<= 31` Lines)

| File | Lines | Guard & Data Loading |
| :--- | ---: | :--- |
| [`app/(staff)/team/page.tsx`](file:///d:/Running%20Works/05.%20Personal%20Projects/CNIT%20Official%20Website/cnit-webapp/app/(staff)/team/page.tsx) | 31 | `requireModule("team")` + `listEmployees()` |
| [`app/(staff)/attendance/page.tsx`](file:///d:/Running%20Works/05.%20Personal%20Projects/CNIT%20Official%20Website/cnit-webapp/app/(staff)/attendance/page.tsx) | 24 | `requireModule("attendance")` + `getAttendanceDashboard()` |
| [`app/(staff)/leave/page.tsx`](file:///d:/Running%20Works/05.%20Personal%20Projects/CNIT%20Official%20Website/cnit-webapp/app/(staff)/leave/page.tsx) | 30 | `requireModule("leave")` + `listLeaveRequests()` |
| [`app/(staff)/payroll/page.tsx`](file:///d:/Running%20Works/05.%20Personal%20Projects/CNIT%20Official%20Website/cnit-webapp/app/(staff)/payroll/page.tsx) | 24 | `requireModule("payroll")` + `listSalarySheets()` |

### D. Modular HR Client Components (`components/hr/`) — 9 Files

| File | Lines | Purpose |
| :--- | ---: | :--- |
| [`components/hr/team-view.tsx`](file:///d:/Running%20Works/05.%20Personal%20Projects/CNIT%20Official%20Website/cnit-webapp/components/hr/team-view.tsx) | 671 | Directory filters, Grid/Table switcher, detail modal, dynamic roles modal, delete `<AlertDialog>` |
| [`components/hr/employee-form-sheet.tsx`](file:///d:/Running%20Works/05.%20Personal%20Projects/CNIT%20Official%20Website/cnit-webapp/components/hr/employee-form-sheet.tsx) | 474 | Fixed-header/footer Add/Edit Employee `<Sheet>` with `<FlatDatePicker>`, `<FlatTimePicker>`, `+ Create New Department...` |
| [`components/hr/attendance-view.tsx`](file:///d:/Running%20Works/05.%20Personal%20Projects/CNIT%20Official%20Website/cnit-webapp/components/hr/attendance-view.tsx) | 737 | Live BD Clock-In/Out banner, Live Roster, Late Permissions review, Holidays grid |
| [`components/hr/attendance-reports-tab.tsx`](file:///d:/Running%20Works/05.%20Personal%20Projects/CNIT%20Official%20Website/cnit-webapp/components/hr/attendance-reports-tab.tsx) | 437 | Fixed `rangeType` live switcher, custom date filter, dynamic PDF export, desktop table + mobile cards |
| [`components/hr/attendance-admin-dialogs.tsx`](file:///d:/Running%20Works/05.%20Personal%20Projects/CNIT%20Official%20Website/cnit-webapp/components/hr/attendance-admin-dialogs.tsx) | 455 | `ManualAttendanceDialog`, `LatePermissionDialog`, `AddHolidayDialog` |
| [`components/hr/leave-view.tsx`](file:///d:/Running%20Works/05.%20Personal%20Projects/CNIT%20Official%20Website/cnit-webapp/components/hr/leave-view.tsx) | 721 | True day-sum KPIs, dynamic tabs, team approved schedule, safe RFC-4180 CSV export, review dialog |
| [`components/hr/leave-form-sheet.tsx`](file:///d:/Running%20Works/05.%20Personal%20Projects/CNIT%20Official%20Website/cnit-webapp/components/hr/leave-form-sheet.tsx) | 269 | Fixed-header/footer Leave application `<Sheet>` with Full-Day / Half-Day duration preview |
| [`components/hr/payroll-view.tsx`](file:///d:/Running%20Works/05.%20Personal%20Projects/CNIT%20Official%20Website/cnit-webapp/components/hr/payroll-view.tsx) | 581 | Month+Year `<Select>` pickers, 4 KPIs, batch generate `<AlertDialog>`, dynamic Payslip PDF download |
| [`components/hr/payroll-edit-dialog.tsx`](file:///d:/Running%20Works/05.%20Personal%20Projects/CNIT%20Official%20Website/cnit-webapp/components/hr/payroll-edit-dialog.tsx) | 635 | `ManualPayslipSheet`, `EditPayrollDialog` (allowances/bonus/deductions), `MarkPaidDialog` (atomic ledger payout) |

---

## 3. Verification & Compliance Summary

| Verification Check | Scope | Result |
| :--- | :--- | :--- |
| **Route Type Generation & Compile** | `npx next typegen` + `npx tsc --noEmit` | **PASS** — `0` errors (`TSC_EXIT=0`) |
| **Explicit `any` Audit** | All 19 Phase 3B files | **PASS** — `0` matches |
| **Native `<input type="date\|time\|month">`** | All 19 Phase 3B files | **PASS** — `0` matches |
| **Raw HTML `<input>`/`<textarea>`/`<table>`** | Case-sensitive scan across all 19 files | **PASS** — `0` matches |
| **Browser `confirm()` Audit** | All 19 Phase 3B files | **PASS** — `0` matches (`<AlertDialog>` used) |
| **Static `jsPDF` Import Audit** | All Phase 3B pages & `components/hr/` | **PASS** — `0` static imports (dynamic `import()` only) |
| **Supabase Import Audit** | All 19 Phase 3B files | **PASS** — `0` matches |
| **Form Field Placeholder Audit** | All visible `<Input>` & `<Textarea>` in `components/hr/` | **PASS** — `0` missing placeholders |
| **Thin RSC Boundary Audit** | All 4 migrated `page.tsx` routes | **PASS** — 24–31 lines each (`< 120` limit) |

---

## 4. Ready to Test Locally

Open `localhost:3000` against your imported Laragon MySQL (`cnit_hq_v2`) data:
- `/team` — All 6 migrated employees, department filtering, role assignment, and RBAC salary protection.
- `/attendance` — Live BD Clock-In/Out, 330 imported attendance logs, working range selector, 11 imported holidays, and PDF report export.
- `/leave` — All 17 imported leave requests, accurate Total Approved Days KPI, half-day requests, and safe CSV export.
- `/payroll` — Month/Year picker, batch payroll run generation, bonus/deduction editing, atomic Mark Paid → Ledger expense posting, and real branded PDF Payslip downloads.

**Next Suggested Step:** Proceed to **Phase 3C** (`Domains`, `Reminders`, `Generator Logs`, `Vault`).
