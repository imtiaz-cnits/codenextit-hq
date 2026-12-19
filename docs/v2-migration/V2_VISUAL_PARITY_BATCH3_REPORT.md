# Visual Parity Pass — Batch 3 Report (People & HR)

**Branch:** `v2-prisma-mysql`
**Reference Design Branch / Tag:** `legacy-v1-design` (`v1.0-legacy-design`)
**Scope:** UI-only Visual Parity Pass for all 4 People & HR modules — **Team (`/team`)**, **Attendance (`/attendance`)**, **Leave (`/leave`)**, and **Payroll (`/payroll`)**
**Verification Status:** `TYPEGEN_EXIT=0` · `TSC_EXIT=0` · **0 backend/security files modified**

---

## 1. Executive Summary

All 4 People & HR modules have been restored to match the exact visual hierarchy, glassmorphic card palettes, badges, interactive calendars, modals, and form layouts from `legacy-v1-design` while keeping 100% of our v2 Prisma MySQL Server Actions, Better Auth SSR guards, server-side RBAC, and Phase 3B HR bug fixes intact.

- **Strictly UI-Only Changes:** Only **11 files** under `components/hr/` were modified or extracted (`9` updated + `2` newly extracted modular calendar components). Zero changes were made to `prisma/`, `lib/`, `app/actions/`, `app/api/`, or `lib/pdf/`.
- **Build & Type Safety:** `npx next typegen` + `npx tsc --noEmit` passed with **0 errors (`TYPEGEN_EXIT=0 TSC_EXIT=0`)**.
- **Rule & Design Compliance (11/11 files):**
  - `explicit_any`: **0**
  - `native_date_time_month` (`<input/Input type="date|time|month">`): **0**
  - `raw_html_controls` (`<input>`, `<textarea>`, `<table>`): **0**
  - `browser_confirm` (`confirm()`): **0** (all destructive actions use `<AlertDialog>`)
  - `supabase_import`: **0**

---

## 2. Module-by-Module Visual Parity Summary

### A. Team Directory (`/team`)
- **Files:** [team-view.tsx](file:///d:/Running%20Works/05.%20Personal%20Projects/CNIT%20Official%20Website/cnit-webapp/components/hr/team-view.tsx), [employee-form-sheet.tsx](file:///d:/Running%20Works/05.%20Personal%20Projects/CNIT%20Official%20Website/cnit-webapp/components/hr/employee-form-sheet.tsx)
- **Restored v1 Visual Elements:**
  - Header count wording (`{n} people across {deptCount} departments.`) alongside desktop Grid/Table view toggle and `Add Employee` CTA.
  - Interactive 4-column employee cards (`bg-card/65 border border-border/50 hover:border-primary/20 hover:shadow-lg hover:-translate-y-0.5`) with top-right hover `MoreVertical` quick-action menu (`View Details`, `Edit Employee`, `Enable / Disable Account` in green/orange, `Manage Access`, and `Delete` via `<AlertDialog>`).
  - `h-12 w-12 border-2 border-background shadow-sm` avatars with white initials (`text-white`), clean department badge + non-active status chips, and signature 3rd contact row (`<Heart /> {bloodGroup} · joined {date}`).
  - Card footer displaying admin-only `{salary}/mo` (or `"Team Member"` for non-admin staff) + `ID: {code}` chip.
  - v1 Employee Detail Modal (`sm:max-w-[500px] p-5`) with `h-16 w-16 border-4 border-muted` avatar, `text-2xl` title, `text-primary` designation, and 2-column uppercase `InfoItem` grid.
  - Dynamic DB Role Management modal styled with v1 bordered list rows (`Grant` / `Revoke` buttons + `Save Roles`).
  - `EmployeeFormSheet`: added live currency prefix (`৳` / `$`) inside the Base Monthly Salary input and wrapped Custom Office Start/End `<FlatTimePicker>` controls inside v1's tinted `p-4 bg-primary/5 rounded-2xl border border-primary/10` container.
- **Preserved v2 Safeguards:** Server-side `baseSalary` RBAC hiding (`null` for non-admin staff), dynamic DB role assignment, `<FlatDatePicker>` / `<FlatTimePicker>`, `+ Create New Department...` pattern, and fixed-header/footer `<Sheet>`.

### B. Attendance Management (`/attendance`)
- **Files:** [attendance-view.tsx](file:///d:/Running%20Works/05.%20Personal%20Projects/CNIT%20Official%20Website/cnit-webapp/components/hr/attendance-view.tsx), [attendance-reports-tab.tsx](file:///d:/Running%20Works/05.%20Personal%20Projects/CNIT%20Official%20Website/cnit-webapp/components/hr/attendance-reports-tab.tsx), [attendance-admin-dialogs.tsx](file:///d:/Running%20Works/05.%20Personal%20Projects/CNIT%20Official%20Website/cnit-webapp/components/hr/attendance-admin-dialogs.tsx), [attendance-holiday-calendar.tsx](file:///d:/Running%20Works/05.%20Personal%20Projects/CNIT%20Official%20Website/cnit-webapp/components/hr/attendance-holiday-calendar.tsx)
- **Restored v1 Visual Elements:**
  - `Attendance Management` header with blue-tinted `Late Permission` outline button and primary `Manual Entry` CTA.
  - Gradient Hero Clock-In / Clock-Out card (`bg-gradient-to-br from-background via-card/70 to-primary/5`) featuring live `Asia/Dhaka` BD time pill, holiday pulsing `<Coffee />` badge + `"Work on holiday?"` pill toggle (`Enabled` / `Off`), half-day leave amber badge, and pulsing amber `<Lock /> Locked ({cooldown}m)` cooldown indicator.
  - 4-tab responsive switcher (`Today's Roster`, `Reports`, `Late Permissions`, `Holidays`).
  - `Today's Roster` wrapped inside v1's gradient `Real-time Status` / `My Attendance Status` card with `bg-muted/30` desktop table headers, white-initials avatars, uppercase designation subtitles, exact v1 status pills (`Working`, `Done`, `Yet to Clock In`, `Absent`, `Holiday`, `On Leave`, `½ Day Leave`, `Permitted Late`, pulsing `Late`), inline self Clock In/Out row action, and dashed-divider mobile roster cards.
  - `Reports` tab wrapped inside v1's unified `Attendance Reports` card with top `Late Permission`, `Manual Entry`, and red-icon `Export PDF` actions, tinted filter bar (`Range Type`, `From`/`To`, `Staff Wise`, `Status Filter`), uppercase status badges (`PRESENT` / `ACTIVE` / `PERMITTED LATE` / `LATE (+Xm)`), mobile cards, and bottom pagination bar (`10` / `50` / `100` rows per page + Prev/Next controls).
  - Extracted modular 7-column `HolidayCalendarCard` (`Sun–Sat`, `Prev / Today / Next`, Friday `Weekend` + orange Holiday popovers) above the company holidays card grid.
  - `LatePermissionDialog` restored with v1's centered icon header, 4 quick-select window buttons (`1h`, `1.5h`, `2h`, `2.5h`), Admin custom minutes dashed-border input with `Admin` badge, and live grace-until preview (`Office starts at ... → grace until ...`).
- **Preserved v2 Fixes:** Server-side `Asia/Dhaka` late evaluation, 30-minute clock-out cooldown, half-day leave clock-in allowance, working `rangeType` preset date fetcher, and dynamic-import `@/lib/pdf/attendance` export.

### C. Leave Management (`/leave`)
- **Files:** [leave-view.tsx](file:///d:/Running%20Works/05.%20Personal%20Projects/CNIT%20Official%20Website/cnit-webapp/components/hr/leave-view.tsx), [leave-form-sheet.tsx](file:///d:/Running%20Works/05.%20Personal%20Projects/CNIT%20Official%20Website/cnit-webapp/components/hr/leave-form-sheet.tsx), [leave-calendar.tsx](file:///d:/Running%20Works/05.%20Personal%20Projects/CNIT%20Official%20Website/cnit-webapp/components/hr/leave-calendar.tsx)
- **Restored v1 Visual Elements:**
  - `Leave Requests` header + `New Request` CTA and v1 `StatCard` KPI strip (`text-3xl font-bold` + tinted pill badges) including accurate `Total Approved Days`.
  - Dynamic responsive tabs (`Staff Requests`, `My Requests`, `Calendar`, `Reports`) matching exact active trigger count (`md:grid-cols-4` for admin, `md:grid-cols-3` for staff).
  - Desktop table (`bg-muted/50` bold headers, white-initials avatars, rounded leave type + `½ Day` badges, `<Eye />` Details + Approve/Reject/Delete buttons) and v1 dashed-divider mobile cards.
  - Restored v1 `LeaveDetailsDialog` (`rounded-[1.5rem] p-5`) with applicant summary card, Leave Type & Duration breakdown (including half-day period/time), dashed italic Reason box, processed metadata, and quick Approve/Reject/Delete controls.
  - Restored full interactive 7-column `TeamLeaveCalendar` (`Sun–Sat`, `Prev / Today / Next`, color-coded leave pills with `<Popover>` details) extracted cleanly into `components/hr/leave-calendar.tsx`.
  - `Reports` tab restored inside v1's `Leave Report` card with inline `From` / `To` `<FlatDatePicker>`, Status `<Select>`, `Export Safe CSV`, and 4-card `SummaryCard` row (`Total Leave Days` true sum, Approved, Pending, Rejected).
  - `LeaveFormSheet`: restored v1 segmented `Full Day(s)` / `Half Day` toggle control, bilingual Bengali leave type & half-period labels (`নৈমিত্তিক ছুটি`, `সকাল`, `বিকাল`), and dashed half-day info note.
- **Preserved v2 Fixes:** Accurate `sumLeaveDays()` (`0.5` half-day + inclusive multi-day ranges), RFC-4180 formula-injection-safe CSV export, review-note approval modal, and `<AlertDialog>` delete confirmation.

### D. Staff Payroll (`/payroll`)
- **Files:** [payroll-view.tsx](file:///d:/Running%20Works/05.%20Personal%20Projects/CNIT%20Official%20Website/cnit-webapp/components/hr/payroll-view.tsx), [payroll-edit-dialog.tsx](file:///d:/Running%20Works/05.%20Personal%20Projects/CNIT%20Official%20Website/cnit-webapp/components/hr/payroll-edit-dialog.tsx)
- **Restored v1 Visual Elements:**
  - `Staff Payroll` header with Month + Year `shadcn/ui <Select>` controls (preserving 0 `<Input type="month">`), `Generate Run` outline button, and `Add Payslip` CTA.
  - Restored v1's iconic 2-column Hero KPI cards (`Paid this month` with emerald `{n} payouts` badge + `Pending (draft / approved)` with muted `{n} sheets` badge, `text-3xl font-bold`, and subtle Gross / Net / Deductions sub-captions).
  - `Salary Sheets · {monthKey}` card header, `pl-6`/`pr-6` table spacing, admin-only Employee column (hidden for non-admin self-view like v1), white-initials avatars, v1 allowances breakdown subtext (`Trans: X | Med: Y | Bonus: Z`), capitalized v1 status pills (`paid` emerald, `approved` blue, `draft` slate), and `Slip` PDF download button.
  - Colored section headers (`Allowances` in primary, `Deductions` in destructive) inside `ManualPayslipSheet` and rounded-2xl polish on `EditPayrollDialog` and `MarkPaidDialog`.
- **Preserved v2 Fixes:** Row-level self-read isolation, Month + Year `<Select>` pickers, atomic `markSalaryPaid` + ledger posting, Edit/Delete draft controls, and real dynamic-import `@/lib/pdf/payslip` PDF downloads.

---

## 3. Modified & Extracted Files Inventory

All 11 files touched since Batch 2 (`V2_VISUAL_PARITY_BATCH2_REPORT.md`) are strictly UI components inside `components/hr/`:

| File | Action | Lines | Role |
| :--- | :--- | ---: | :--- |
| [team-view.tsx](file:///d:/Running%20Works/05.%20Personal%20Projects/CNIT%20Official%20Website/cnit-webapp/components/hr/team-view.tsx) | Updated | 772 | Team cards, hover dropdown, v1 Detail & Access modals |
| [employee-form-sheet.tsx](file:///d:/Running%20Works/05.%20Personal%20Projects/CNIT%20Official%20Website/cnit-webapp/components/hr/employee-form-sheet.tsx) | Updated | 480 | Currency prefix & tinted Office Hours container |
| [attendance-view.tsx](file:///d:/Running%20Works/05.%20Personal%20Projects/CNIT%20Official%20Website/cnit-webapp/components/hr/attendance-view.tsx) | Updated | 1,034 | Gradient hero punch card, Real-time Status roster, tabs |
| [attendance-reports-tab.tsx](file:///d:/Running%20Works/05.%20Personal%20Projects/CNIT%20Official%20Website/cnit-webapp/components/hr/attendance-reports-tab.tsx) | Updated | 691 | Unified reports card, tinted filters, pagination bar |
| [attendance-admin-dialogs.tsx](file:///d:/Running%20Works/05.%20Personal%20Projects/CNIT%20Official%20Website/cnit-webapp/components/hr/attendance-admin-dialogs.tsx) | Updated | 528 | Quick-pick late window pills + live grace preview |
| [attendance-holiday-calendar.tsx](file:///d:/Running%20Works/05.%20Personal%20Projects/CNIT%20Official%20Website/cnit-webapp/components/hr/attendance-holiday-calendar.tsx) | Created | 194 | Extracted 7-column interactive Holiday Calendar |
| [leave-view.tsx](file:///d:/Running%20Works/05.%20Personal%20Projects/CNIT%20Official%20Website/cnit-webapp/components/hr/leave-view.tsx) | Updated | 1,107 | Stat cards, `<Eye />` detail modal, Report summary cards |
| [leave-form-sheet.tsx](file:///d:/Running%20Works/05.%20Personal%20Projects/CNIT%20Official%20Website/cnit-webapp/components/hr/leave-form-sheet.tsx) | Updated | 306 | Segmented Full/Half-Day toggle & bilingual labels |
| [leave-calendar.tsx](file:///d:/Running%20Works/05.%20Personal%20Projects/CNIT%20Official%20Website/cnit-webapp/components/hr/leave-calendar.tsx) | Created | 216 | Extracted 7-column interactive Team Leave Calendar |
| [payroll-view.tsx](file:///d:/Running%20Works/05.%20Personal%20Projects/CNIT%20Official%20Website/cnit-webapp/components/hr/payroll-view.tsx) | Updated | 601 | 2-column Hero KPI cards, allowances breakdown, v1 badges |
| [payroll-edit-dialog.tsx](file:///d:/Running%20Works/05.%20Personal%20Projects/CNIT%20Official%20Website/cnit-webapp/components/hr/payroll-edit-dialog.tsx) | Updated | 642 | Colored Allowances/Deductions dividers & dialog polish |

---

## 4. Verification Results

| Check | Command / Scope | Result |
| :--- | :--- | :--- |
| Next Route Types | `npx next typegen` | **PASS** (`TYPEGEN_EXIT=0`) |
| TypeScript Strict Check | `npx tsc --noEmit` | **PASS** (`TSC_EXIT=0`) |
| Explicit `any` Scan | `components/hr/*.tsx` (11 files) | **0 hits** |
| Native Date/Time/Month Scan | `components/hr/*.tsx` (11 files) | **0 hits** |
| Raw HTML `<input>`/`<textarea>`/`<table>` | `components/hr/*.tsx` (11 files, case-sensitive) | **0 hits** |
| Browser `confirm()` Scan | `components/hr/*.tsx` (11 files) | **0 hits** |
| Legacy Supabase Imports | `components/hr/*.tsx` (11 files) | **0 hits** |
| Backend Isolation Audit | `prisma/`, `lib/`, `app/actions/`, `app/api/` | **0 files modified** |
