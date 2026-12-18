-- =========================================================================
-- CodeNext IT HQ — P0 Critical Security & RLS Hardening Migration
-- =========================================================================
-- NON-DESTRUCTIVE SCRIPT (No DROP TABLE, DROP COLUMN, TRUNCATE, or DELETE on data).
-- Review carefully before executing manually in the Supabase SQL Editor.
--
-- Covers:
-- 1. Safe admin helper function (public.is_admin) + search_path hardening
-- 2. Storage bucket RLS hardening for private 'vault_attachments'
-- 3. Security-invoker enforcement on financial analytical views
-- 4. Hardening SECURITY DEFINER RPCs (STABLE, search_path, admin/staff guard)
-- 5. Admin-only RLS on sensitive financial tables (transactions, salary_sheets)
-- =========================================================================

BEGIN;

-- ==========================================
-- 1. HARDENED SECURITY HELPER FUNCTIONS
-- ==========================================

-- Helper: Check if user is an authorized admin (super_admin or admin).
-- Uses role::text comparison so it works safely whether user_roles.role
-- is the legacy app_role enum or text (with custom_roles).
CREATE OR REPLACE FUNCTION public.is_admin(_user_id uuid)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
STABLE
PARALLEL SAFE
SET search_path = public
AS $$
BEGIN
    RETURN EXISTS (
        SELECT 1
        FROM public.user_roles
        WHERE user_id = _user_id
          AND role::text IN ('super_admin', 'admin')
    );
END;
$$;

-- Harden existing is_staff helper with fixed search_path
CREATE OR REPLACE FUNCTION public.is_staff(_user_id uuid)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
STABLE
PARALLEL SAFE
SET search_path = public
AS $$
BEGIN
    RETURN EXISTS (
        SELECT 1
        FROM public.user_roles
        WHERE user_id = _user_id
          AND role::text != 'client'
    );
END;
$$;

-- Harden existing get_client_id helper with fixed search_path
CREATE OR REPLACE FUNCTION public.get_client_id(_user_id uuid)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
STABLE
PARALLEL SAFE
SET search_path = public
AS $$
DECLARE
    cid uuid;
BEGIN
    SELECT client_id INTO cid
    FROM public.profiles
    WHERE id = _user_id;
    RETURN cid;
END;
$$;


-- ==========================================
-- 2. STORAGE BUCKET RLS HARDENING (vault_attachments)
-- ==========================================

-- Replace overly permissive authenticated-user policies with staff-only policies
DROP POLICY IF EXISTS "Allow authenticated users to insert objects into vault_attachments" ON storage.objects;
DROP POLICY IF EXISTS "Allow authenticated users to select objects from vault_attachments" ON storage.objects;
DROP POLICY IF EXISTS "Allow authenticated users to delete objects from vault_attachments" ON storage.objects;

DROP POLICY IF EXISTS "Staff can insert objects into vault_attachments" ON storage.objects;
DROP POLICY IF EXISTS "Staff can select objects from vault_attachments" ON storage.objects;
DROP POLICY IF EXISTS "Staff can delete objects from vault_attachments" ON storage.objects;

CREATE POLICY "Staff can insert objects into vault_attachments"
ON storage.objects
FOR INSERT
TO authenticated
WITH CHECK (
    bucket_id = 'vault_attachments'
    AND public.is_staff(auth.uid())
);

CREATE POLICY "Staff can select objects from vault_attachments"
ON storage.objects
FOR SELECT
TO authenticated
USING (
    bucket_id = 'vault_attachments'
    AND public.is_staff(auth.uid())
);

CREATE POLICY "Staff can delete objects from vault_attachments"
ON storage.objects
FOR DELETE
TO authenticated
USING (
    bucket_id = 'vault_attachments'
    AND public.is_staff(auth.uid())
);


-- ==========================================
-- 3. SECURE FINANCIAL VIEWS (security_invoker = true)
-- ==========================================
-- Enforces underlying table RLS policies for the calling user instead of view owner.

ALTER VIEW IF EXISTS public.view_monthly_pnl SET (security_invoker = true);
ALTER VIEW IF EXISTS public.view_client_dues SET (security_invoker = true);
ALTER VIEW IF EXISTS public.view_founder_equity SET (security_invoker = true);


-- ==========================================
-- 4. SECURE SECURITY DEFINER RPCs
-- ==========================================

-- 4.1 Category expense breakdown RPC (Admin-only to match transactions RLS)
CREATE OR REPLACE FUNCTION public.get_expense_breakdown(start_date DATE, end_date DATE)
RETURNS TABLE (
    category VARCHAR,
    total_amount NUMERIC(12,2),
    currency VARCHAR
)
LANGUAGE plpgsql
SECURITY DEFINER
STABLE
SET search_path = public
AS $$
BEGIN
    IF NOT public.is_admin(auth.uid()) THEN
        RAISE EXCEPTION 'Unauthorized';
    END IF;

    RETURN QUERY
    SELECT
        t.category::VARCHAR,
        SUM(t.amount)::NUMERIC(12,2) AS total_amount,
        t.currency::VARCHAR
    FROM public.transactions t
    WHERE t.type = 'expense'
      AND t.date BETWEEN start_date AND end_date
    GROUP BY t.category, t.currency;
END;
$$;

-- 4.2 Nested note folder breadcrumbs RPC
CREATE OR REPLACE FUNCTION public.get_folder_breadcrumbs(target_folder_id UUID)
RETURNS TABLE (
    id UUID,
    name VARCHAR,
    parent_id UUID,
    breadcrumb_path TEXT[]
)
LANGUAGE plpgsql
SECURITY DEFINER
STABLE
SET search_path = public
AS $$
BEGIN
    IF NOT public.is_staff(auth.uid()) THEN
        RAISE EXCEPTION 'Unauthorized';
    END IF;

    RETURN QUERY
    WITH RECURSIVE folder_path AS (
        SELECT f.id, f.name, f.parent_id, ARRAY[f.name::text] AS path
        FROM public.note_folders f
        WHERE f.id = target_folder_id

        UNION ALL

        SELECT f.id, f.name, f.parent_id, f.name::text || p.path
        FROM public.note_folders f
        INNER JOIN folder_path p ON f.id = p.parent_id
    )
    SELECT p.id, p.name, p.parent_id, p.path
    FROM folder_path p;
END;
$$;


-- ==========================================
-- 5. TIGHTEN SENSITIVE FINANCIAL TABLE RLS
-- ==========================================

-- 5.1 Transactions Ledger: restrict read/write to super_admin & admin only
ALTER TABLE public.transactions ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Staff can manage all transactions" ON public.transactions;
DROP POLICY IF EXISTS "Admins can manage all transactions" ON public.transactions;

CREATE POLICY "Admins can manage all transactions"
ON public.transactions
FOR ALL
TO authenticated
USING (public.is_admin(auth.uid()))
WITH CHECK (public.is_admin(auth.uid()));

-- 5.2 Salary Sheets: restrict full access to super_admin & admin,
-- while allowing staff to read only their own salary sheet rows via EXISTS
ALTER TABLE public.salary_sheets ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Staff can manage all salary sheets" ON public.salary_sheets;
DROP POLICY IF EXISTS "Admins can manage all salary sheets" ON public.salary_sheets;

CREATE POLICY "Admins can manage all salary sheets"
ON public.salary_sheets
FOR ALL
TO authenticated
USING (public.is_admin(auth.uid()))
WITH CHECK (public.is_admin(auth.uid()));

DROP POLICY IF EXISTS "Employees can view their own salary sheets" ON public.salary_sheets;

CREATE POLICY "Employees can view their own salary sheets"
ON public.salary_sheets
FOR SELECT
TO authenticated
USING (
    EXISTS (
        SELECT 1
        FROM public.employees e
        WHERE e.id = salary_sheets.employee_id
          AND e.profile_id = auth.uid()
    )
);

COMMIT;
