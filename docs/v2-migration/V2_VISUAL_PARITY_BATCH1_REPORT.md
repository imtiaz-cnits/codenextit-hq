# Visual Parity Pass — Batch 1 Report (Global Theme, Shell, Login & Dashboard)

**Date:** 2026-12-19  
**Active Branch:** `v2-prisma-mysql`  
**Reference Backup Created:** `legacy-v1-design` branch + annotated tag `v1.0-legacy-design` (from `main`)  
**Type Check:** `npx next typegen` ✓ & `npx tsc --noEmit` → **`TSC_EXIT=0` (0 errors)**  
**Backend Guardrail Check:** **`0`** modifications to `prisma/`, `lib/prisma.ts`, `lib/auth.ts`, `lib/rbac.ts`, `app/actions/*`, `app/api/*`, or `lib/billing/*`

---

## 1. Visual Diff Audit Against `legacy-v1-design`

| Area / File | Status vs `legacy-v1-design` | Action Taken |
| --- | --- | --- |
| `app/globals.css` | **0 lines changed** (100% identical OKLCH tokens, gradients, `shadow-card`, `shadow-elegant`, Bangla font fallback, scrollbars) | Verified unchanged |
| `app/layout.tsx` | **0 lines changed** (exact same Google fonts, `NextTopLoader`, dark-mode script) | Verified unchanged |
| `app/login/page.tsx` & `app/login/login-form.tsx` | **Pixel-identical** (`gradient-subtle`, `gradient-primary shadow-elegant` icon badge, `CodeNext HQ`, `Card shadow-elegant`, Google SVG button, Sign up link) wired to Better Auth | Verified unchanged |
| `components/layout/StaffSidebar.tsx`, `StaffHeader.tsx`, `components/shell/app-shell.tsx` | Exact v1 layout, widths, `h-14` header, branding block, `⌘K` search trigger, and active item styling; v2 nav items (`Services & Billing`, `Software Licenses`, `Support Tickets`) inherit identical styling | Verified unchanged |
| `components/layout/notification-bell.tsx` | Notification dot colors had drifted to generic Tailwind colors (`amber-500`/`emerald-500`) and added count text in header | Restored exact v1 theme semantic dots (`bg-warning`, `bg-success`, `bg-destructive`, `bg-info`) and exact v1 header (`Notifications` + `Mark all read` link) |
| `components/dashboard/bd-clock-widget.tsx` | **0 lines changed** from v1 | Verified unchanged |
| `components/dashboard/daily-ayat-widget.tsx` | Card border had drifted from `border-2 border-primary/10` to `border border-border/50` | Restored exact v1 `border-2 border-primary/10` on both `DailyAyatWidget` and `DailyHadithWidget` while keeping server-fed props (no client `quran.json` bundle) |
| `app/(staff)/dashboard/page.tsx` & `dashboard-view.tsx` | **Major layout drift:** v2 had replaced the signature v1 5-column KPI grid, `Today's Attendance` KPI, and the right-hand `Inspect Staff Hours` + `Today's Hours` + `This Week's Hours` + `Weekly Hours Log (Sat–Thu)` modal | **Fully restored to exact v1 visual layout & interactions**, backed 100% by live Prisma MySQL queries (`Promise.all()`) |

---

## 2. Exact Visual & Functional Parity Restored on `/dashboard`

1. **Header & Quick Actions:** Restored exact v1 `Command Center` greeting (`Welcome back, {userName}. Here's what's happening.`) and v1 right-side action buttons (`+ New lead` → `/leads`, `Create invoice` → `/finance/invoices`).
2. **Exact v1 5-Column KPI Grid (`xl:grid-cols-5`) & `shadow-card` Semantic Accents:**
   - **Super Admin:** `Monthly Revenue (BDT)`, `Monthly Revenue (USD)`, `Active Clients`, `Renewals < 30d` (with critical `<15d` rose highlight), and **`Today's Attendance`** (`Holiday` / `Weekend` / `On Leave` / `Present` / `Logged Out` / `Yet to Clock In` / `Absent` with Asia/Dhaka clock-in/out time).
   - **Staff:** `Today's Attendance`, `My Pending Tasks` (`due today` counter), `Active Projects`, and `Leave Balance` (`20d` yearly / `2d` monthly balance).
3. **Signature v1 3-Column Bento Grid (`lg:grid-cols-3`):**
   - **Left 2 Columns:** `<DailyAyatWidget />` + `<DailyHadithWidget />` with restored `border-2 border-primary/10` v1 styling (still 100% server-fed with zero `quran.json` client bloat).
   - **Right 1 Column (Live Prisma Staff Hours):**
     - Super Admin **`Inspect Staff Hours`** selector card (`border-primary/20 bg-primary/[0.02]`) dynamically recalculating attendance, daily hours, weekly hours, and breakdown modal for any active employee.
     - **`Today's Hours`** card with pulsing emerald active dot, `Xh Ym` monospace readout, leave credit badges (`½ DAY LEAVE · 4h credited` / `FULL DAY LEAVE · 8h credited`), and gradient progress bar.
     - **`This Week's Hours`** card (`Sat–Thu · 48h target`), clickable to open the exact v1 **`Weekly Hours Log (Saturday - Thursday)` Dialog** (`shadcn/ui <Table>`, `LATE` badges, progress bar, and 4-column summary strip).
4. **v2 Operations Pulse (Below the v1 Fold):** Preserved live v2 `Active Services`, `Software Licenses`, `Pending Proofs`, `Recent Invoices`, and `Upcoming Renewals` cards below the signature v1 grid using matching `shadow-card` aesthetics so zero v2 functionality was lost.

---

## 3. Batch 1 Modified Files & Verification

| File | Explicit `any` | Legacy Supabase / `quran.json` | Raw HTML Inputs/Tables |
| --- | :---: | :---: | :---: |
| `app/(staff)/dashboard/page.tsx` | 0 | 0 | 0 |
| `app/(staff)/dashboard/dashboard-view.tsx` | 0 | 0 | 0 |
| `components/dashboard/daily-ayat-widget.tsx` | 0 | 0 | 0 |
| `components/layout/notification-bell.tsx` | 0 | 0 | 0 |

- **`legacy-v1-design` branch & `v1.0-legacy-design` tag:** Created locally from `main` (ready for `git push origin legacy-v1-design --tags` whenever you want to push to remote).
- **`npx next typegen` + `npx tsc --noEmit`:** Passed with **0 errors (`TSC_EXIT=0`)**.
- Ready to preview `/login` and `/dashboard` in the browser, then proceed to **Batch 2 (Vault, Notes & Generator Logs)**.
