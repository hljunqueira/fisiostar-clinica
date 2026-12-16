-- =====================================================
-- FisioStar - Suporte a Planos Combo / Multi-Modalidade
-- Adiciona coluna JSONB opcional modality_quotas em
-- patient_plans e plan_templates (100% retrocompatível)
-- =====================================================

ALTER TABLE public.patient_plans
    ADD COLUMN IF NOT EXISTS modality_quotas JSONB DEFAULT NULL;

ALTER TABLE public.plan_templates
    ADD COLUMN IF NOT EXISTS modality_quotas JSONB DEFAULT NULL;

COMMENT ON COLUMN public.patient_plans.modality_quotas IS
    'Array JSONB de cotas por modalidade: [{ modality, totalSessions, remainingSessions, allocatedValue? }]. NULL para planos simples.';

COMMENT ON COLUMN public.plan_templates.modality_quotas IS
    'Array JSONB de cotas padrão por modalidade para planos combo: [{ modality, totalSessions, remainingSessions, allocatedValue? }]. NULL para planos simples.';
