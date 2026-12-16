-- Migração idempotente: Recurso de agenda "Raia Livre" (sem profissional vinculado)
-- Vinculado à unidade com piscina (FisioStar - Araranguá | Matriz)

BEGIN;

-- 1. Especialidade "Raia Livre"
INSERT INTO public.specialties (name, active)
VALUES ('Raia Livre', true)
ON CONFLICT (name) DO UPDATE SET active = true;

-- 2. Vincular especialidade "Raia Livre" às unidades com piscina
INSERT INTO public.unit_specialties (unit_id, specialty_id)
SELECT u.id, s.id
FROM public.units u
CROSS JOIN public.specialties s
WHERE u.has_pool = true
  AND u.is_active = true
  AND s.name = 'Raia Livre'
ON CONFLICT DO NOTHING;

-- 3. Criar recurso "Raia Livre" em professionals (contract_type = 'resource', sem login/folha)
INSERT INTO public.professionals (name, crf, specialty, hourly_rate, color, contract_type)
VALUES ('Raia Livre', 'RAIA-LIVRE', 'Raia Livre', 0, '#0EA5E9', 'resource')
ON CONFLICT (crf) DO UPDATE
SET name = EXCLUDED.name,
    specialty = EXCLUDED.specialty,
    hourly_rate = 0,
    color = EXCLUDED.color,
    contract_type = 'resource';

-- 4. Vincular "Raia Livre" às unidades com piscina em professional_units
INSERT INTO public.professional_units (professional_id, unit_id)
SELECT p.id, u.id
FROM public.professionals p
CROSS JOIN public.units u
WHERE p.crf = 'RAIA-LIVRE'
  AND u.has_pool = true
  AND u.is_active = true
ON CONFLICT (professional_id, unit_id) DO NOTHING;

COMMIT;
