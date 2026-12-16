-- Migration:
-- 1. Promote Dr. Wlisses (owner) to role = 'admin' preserving all admin + professional portal permissions
-- 2. Grant 'access_professional_portal' to Dr. Pedro Barros (partner) preserving role = 'admin'
-- 3. Drop NOT NULL constraint on patient_plans.expires_at so plans without fixed expiry save cleanly

BEGIN;

-- 1. Dr. Wlisses -> role = 'admin' with full admin + access_professional_portal
UPDATE public.system_users
SET
    role = 'admin',
    custom_permissions = (
        SELECT ARRAY(
            SELECT DISTINCT perm
            FROM unnest(
                COALESCE(custom_permissions, ARRAY[]::text[]) ||
                ARRAY['view_dashboard', 'access_professional_portal']::text[]
            ) AS perm
        )
    ),
    updated_at = NOW()
WHERE lower(email) = 'wlisses@fisiostarclinica.com.br';

-- 2. Dr. Pedro Barros -> keep role = 'admin', add access_professional_portal
UPDATE public.system_users
SET
    custom_permissions = (
        SELECT ARRAY(
            SELECT DISTINCT perm
            FROM unnest(
                COALESCE(custom_permissions, ARRAY[]::text[]) ||
                ARRAY['access_professional_portal']::text[]
            ) AS perm
        )
    ),
    updated_at = NOW()
WHERE lower(email) = 'pedro@fisiostarclinica.com.br';

-- 3. Allow patient_plans.expires_at to be NULL (manual plans without fixed validity)
ALTER TABLE public.patient_plans
    ALTER COLUMN expires_at DROP NOT NULL;

COMMIT;
