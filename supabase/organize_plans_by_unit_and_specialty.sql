-- Migração idempotente: Organização de plan_templates por Unidade e Especialidade
-- 1) Adiciona unit_id em public.plan_templates (NULL = Todas as Unidades)
-- 2) Garante especialidades Hidroginástica, LPF e Quiropraxia
-- 3) Reclassifica automaticamente planos hoje agrupados em 'Avaliação'
-- 4) Vincula planos de piscina à unidade com piscina (FisioStar - Araranguá | Matriz)

BEGIN;

-- 1. Coluna unit_id em plan_templates
ALTER TABLE public.plan_templates
  ADD COLUMN IF NOT EXISTS unit_id UUID REFERENCES public.units(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS idx_plan_templates_unit_id
  ON public.plan_templates (unit_id);

-- 2. Especialidades faltantes
INSERT INTO public.specialties (name, active)
VALUES
  ('Hidroginástica', true),
  ('LPF', true),
  ('Quiropraxia', true)
ON CONFLICT (name) DO UPDATE SET active = true;

-- 3. Reclassificação automática por nome de plano
UPDATE public.plan_templates pt
SET specialty_id = s.id
FROM public.specialties s
WHERE s.name = 'Hidroginástica'
  AND pt.name ILIKE '%HIDROGINAST%';

UPDATE public.plan_templates pt
SET specialty_id = s.id
FROM public.specialties s
WHERE s.name = 'Hidroterapia'
  AND pt.name ILIKE '%HIDROTERAPIA%';

UPDATE public.plan_templates pt
SET specialty_id = s.id
FROM public.specialties s
WHERE s.name = 'Natação'
  AND (pt.name ILIKE '%NATAÇÃO%' OR pt.name ILIKE '%NATACAO%')
  AND pt.name NOT ILIKE '%HIDROTERAPIA%';

UPDATE public.plan_templates pt
SET specialty_id = s.id
FROM public.specialties s
WHERE s.name = 'Raia Livre'
  AND pt.name ILIKE '%RAIA LIVRE%';

UPDATE public.plan_templates pt
SET specialty_id = s.id
FROM public.specialties s
WHERE s.name = 'Pilates'
  AND pt.name ILIKE '%PILATES%';

UPDATE public.plan_templates pt
SET specialty_id = s.id
FROM public.specialties s
WHERE s.name = 'LPF'
  AND pt.name ILIKE '%LPF%';

UPDATE public.plan_templates pt
SET specialty_id = s.id
FROM public.specialties s
WHERE s.name = 'Quiropraxia'
  AND pt.name ILIKE '%QUIROPRAXIA%';

UPDATE public.plan_templates pt
SET specialty_id = s.id
FROM public.specialties s
WHERE s.name = 'Liberação / Massagem'
  AND (pt.name ILIKE '%LIBERAÇÃO%' OR pt.name ILIKE '%LIBERACAO%' OR pt.name ILIKE '%MASSAGEM%');

UPDATE public.plan_templates pt
SET specialty_id = s.id
FROM public.specialties s
WHERE s.name = 'Fisioterapia'
  AND pt.name ILIKE '%FISIOTERAPIA%';

-- 4. Vincular planos de piscina (Hidroginástica, Hidroterapia, Natação, Raia Livre) à unidade Matriz (has_pool = true)
UPDATE public.plan_templates pt
SET unit_id = (
  SELECT id FROM public.units WHERE has_pool = true AND is_active = true ORDER BY name LIMIT 1
)
WHERE pt.unit_id IS NULL
  AND pt.specialty_id IN (
    SELECT id FROM public.specialties
    WHERE name IN ('Hidroginástica', 'Hidroterapia', 'Natação', 'Raia Livre')
  );

COMMIT;
