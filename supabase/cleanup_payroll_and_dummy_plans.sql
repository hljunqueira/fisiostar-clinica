-- Migration: Cleanup dummy 'Particular / Avulso' R$ 0,00 pending rows in patient_plans
-- and duplicate/erroneous Dec 2026 pending payments generated on 2026-12-15 by Professionals.tsx.
-- Safe, idempotent, preserves all paid records, prior months, and any plan linked to revenues.

BEGIN;

-- 1. Remove dummy placeholder 'Particular / Avulso' rows with R$ 0.00, pending, no payment date, no linked revenue
DELETE FROM public.patient_plans pp
WHERE lower(pp.name) LIKE '%particular%avulso%'
  AND COALESCE(pp.total_paid, 0) = 0
  AND pp.payment_status = 'pending'
  AND pp.payment_date IS NULL
  AND NOT EXISTS (
    SELECT 1 FROM public.revenues r WHERE r.patient_plan_id = pp.id
  );

-- 2. Remove the 24 erroneous/duplicate pending payments created on 2026-12-15 for 2026-12-01..2026-12-31
-- (generated without month filter or commission calculation by Professionals.tsx)
DELETE FROM public.payments
WHERE period_start = '2026-12-01'
  AND period_end = '2026-12-31'
  AND status = 'pending'
  AND COALESCE(commission_amount, 0) = 0
  AND created_at::date = '2026-12-15';

COMMIT;
