-- Migração idempotente: Suporte a Pagamento Parcial, Saldo Devedor e Histórico de Abatimentos em patient_plans

BEGIN;

ALTER TABLE public.patient_plans
  ADD COLUMN IF NOT EXISTS amount_paid DECIMAL(10, 2);

ALTER TABLE public.patient_plans
  ADD COLUMN IF NOT EXISTS payment_history JSONB DEFAULT '[]'::jsonb;

-- Backfill seguro para planos já existentes
UPDATE public.patient_plans
SET amount_paid = CASE
    WHEN payment_status = 'paid' THEN COALESCE(total_paid, 0)
    ELSE 0
  END
WHERE amount_paid IS NULL;

UPDATE public.patient_plans
SET payment_history = '[]'::jsonb
WHERE payment_history IS NULL;

COMMIT;
