-- ============================================================================
-- FisioStar Clinic - Security Hardening & Row Level Security (RLS)
-- Generated after incident response (2026-12-13)
-- Enforces:
--   1. Zero anonymous (anon) access to all business tables
--   2. Mandatory binding to public.system_users for every authenticated user
--   3. Role-based write restrictions + anti-privilege-escalation on system_users
--   4. Immutability on audit_logs and patient_evolutions_audit
-- ============================================================================

BEGIN;

-- 1. Helper functions (SECURITY DEFINER with locked search_path)
CREATE OR REPLACE FUNCTION public.is_active_system_user()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.system_users su
    WHERE su.auth_user_id = auth.uid()
  )
  AND EXISTS (
    SELECT 1
    FROM auth.sessions s
    WHERE s.id = NULLIF(auth.jwt()->>'session_id', '')::uuid
      AND s.user_id = auth.uid()
  );
$$;

CREATE OR REPLACE FUNCTION public.get_current_user_role()
RETURNS text
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT su.role::text
  FROM public.system_users su
  WHERE su.auth_user_id = auth.uid()
  LIMIT 1;
$$;

CREATE OR REPLACE FUNCTION public.is_admin_or_manager()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT COALESCE(public.get_current_user_role() IN ('super_admin', 'admin', 'manager'), false);
$$;

CREATE OR REPLACE FUNCTION public.is_financial_or_admin()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT COALESCE(public.get_current_user_role() IN ('super_admin', 'admin', 'manager', 'financial'), false);
$$;

CREATE OR REPLACE FUNCTION public.is_admin_manager_or_secretary()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT COALESCE(public.get_current_user_role() IN ('super_admin', 'admin', 'manager', 'secretary'), false);
$$;

REVOKE ALL ON FUNCTION public.is_active_system_user() FROM PUBLIC;
REVOKE ALL ON FUNCTION public.get_current_user_role() FROM PUBLIC;
REVOKE ALL ON FUNCTION public.is_admin_or_manager() FROM PUBLIC;
REVOKE ALL ON FUNCTION public.is_financial_or_admin() FROM PUBLIC;
REVOKE ALL ON FUNCTION public.is_admin_manager_or_secretary() FROM PUBLIC;

GRANT EXECUTE ON FUNCTION public.is_active_system_user() TO authenticated;
GRANT EXECUTE ON FUNCTION public.get_current_user_role() TO authenticated;
GRANT EXECUTE ON FUNCTION public.is_admin_or_manager() TO authenticated;
GRANT EXECUTE ON FUNCTION public.is_financial_or_admin() TO authenticated;
GRANT EXECUTE ON FUNCTION public.is_admin_manager_or_secretary() TO authenticated;

-- 2. Revoke all anon privileges and enable RLS on EVERY table in public schema
DO $$
DECLARE
  tbl record;
  pol record;
BEGIN
  FOR tbl IN
    SELECT tablename FROM pg_tables WHERE schemaname = 'public'
  LOOP
    EXECUTE format('REVOKE ALL ON TABLE public.%I FROM anon;', tbl.tablename);
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY;', tbl.tablename);

    -- Drop all existing policies to eliminate legacy USING (true) or anon policies
    FOR pol IN
      SELECT policyname FROM pg_policies WHERE schemaname = 'public' AND tablename = tbl.tablename
    LOOP
      EXECUTE format('DROP POLICY IF EXISTS %I ON public.%I;', pol.policyname, tbl.tablename);
    END LOOP;
  END LOOP;
END $$;

-- 3. system_users: prevent privilege escalation (non-admins cannot change role or custom_permissions)
CREATE POLICY "system_users_select_active"
  ON public.system_users FOR SELECT TO authenticated
  USING (public.is_active_system_user());

CREATE POLICY "system_users_insert_admin"
  ON public.system_users FOR INSERT TO authenticated
  WITH CHECK (public.is_admin_or_manager());

CREATE POLICY "system_users_delete_admin"
  ON public.system_users FOR DELETE TO authenticated
  USING (public.is_admin_or_manager());

CREATE POLICY "system_users_update_admin_or_self"
  ON public.system_users FOR UPDATE TO authenticated
  USING (public.is_admin_or_manager() OR auth_user_id = auth.uid())
  WITH CHECK (
    public.is_admin_or_manager()
    OR (
      auth_user_id = auth.uid()
      AND role::text = public.get_current_user_role()
    )
  );

-- 4. audit_logs: read only for admin/manager, append-only (no UPDATE/DELETE)
CREATE POLICY "audit_logs_select_admin"
  ON public.audit_logs FOR SELECT TO authenticated
  USING (public.is_admin_or_manager());

CREATE POLICY "audit_logs_insert_active"
  ON public.audit_logs FOR INSERT TO authenticated
  WITH CHECK (public.is_active_system_user());

-- 5. patient_evolutions_audit: append-only (no UPDATE/DELETE)
CREATE POLICY "patient_evolutions_audit_select_active"
  ON public.patient_evolutions_audit FOR SELECT TO authenticated
  USING (public.is_active_system_user());

CREATE POLICY "patient_evolutions_audit_insert_active"
  ON public.patient_evolutions_audit FOR INSERT TO authenticated
  WITH CHECK (public.is_active_system_user());

-- 6. Financial tables: read for active staff (or financial/admin), write restricted
CREATE POLICY "payments_select_active"
  ON public.payments FOR SELECT TO authenticated
  USING (public.is_active_system_user());

CREATE POLICY "payments_write_financial"
  ON public.payments FOR ALL TO authenticated
  USING (public.is_financial_or_admin())
  WITH CHECK (public.is_financial_or_admin());

CREATE POLICY "expenses_select_financial"
  ON public.expenses FOR SELECT TO authenticated
  USING (public.is_financial_or_admin());

CREATE POLICY "expenses_write_financial"
  ON public.expenses FOR ALL TO authenticated
  USING (public.is_financial_or_admin())
  WITH CHECK (public.is_financial_or_admin());

CREATE POLICY "employee_advances_select_active"
  ON public.employee_advances FOR SELECT TO authenticated
  USING (public.is_active_system_user());

CREATE POLICY "employee_advances_write_financial"
  ON public.employee_advances FOR ALL TO authenticated
  USING (public.is_financial_or_admin())
  WITH CHECK (public.is_financial_or_admin());

-- revenues: financial, admin, manager and secretary (plan payment confirmation)
CREATE POLICY "revenues_select_staff"
  ON public.revenues FOR SELECT TO authenticated
  USING (public.is_financial_or_admin() OR public.is_admin_manager_or_secretary());

CREATE POLICY "revenues_write_staff"
  ON public.revenues FOR ALL TO authenticated
  USING (public.is_financial_or_admin() OR public.is_admin_manager_or_secretary())
  WITH CHECK (public.is_financial_or_admin() OR public.is_admin_manager_or_secretary());

-- 7. Clinic configuration tables: read all active staff, write admin/manager/secretary
DO $$
DECLARE
  cfg_tables text[] := ARRAY[
    'units', 'unit_operating_hours', 'unit_holidays', 'unit_specialties',
    'specialties', 'rooms', 'agreements', 'plan_templates', 'contract_templates'
  ];
  t text;
BEGIN
  FOREACH t IN ARRAY cfg_tables LOOP
    EXECUTE format(
      'CREATE POLICY "%s_select_active" ON public.%I FOR SELECT TO authenticated USING (public.is_active_system_user());',
      t, t
    );
    EXECUTE format(
      'CREATE POLICY "%s_write_staff" ON public.%I FOR ALL TO authenticated USING (public.is_admin_manager_or_secretary()) WITH CHECK (public.is_admin_manager_or_secretary());',
      t, t
    );
  END LOOP;
END $$;

-- 8. Clinical, scheduling, and internal communication tables: strictly active system users
DO $$
DECLARE
  op_tables text[] := ARRAY[
    'patients', 'patient_plans', 'sessions', 'professionals',
    'professional_units', 'professional_services', 'room_reservations',
    'patient_evaluations', 'patient_evolutions', 'patient_contracts',
    'clinical_templates', 'checkin_logs', 'announcements', 'notifications',
    'chat_channels', 'chat_participants', 'chat_messages', 'chat_favorites'
  ];
  t text;
BEGIN
  FOREACH t IN ARRAY op_tables LOOP
    EXECUTE format(
      'CREATE POLICY "%s_all_active" ON public.%I FOR ALL TO authenticated USING (public.is_active_system_user()) WITH CHECK (public.is_active_system_user());',
      t, t
    );
  END LOOP;
END $$;

-- Reload PostgREST schema cache
NOTIFY pgrst, 'reload schema';

COMMIT;
