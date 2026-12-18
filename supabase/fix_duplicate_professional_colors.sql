-- Diferencia cores duplicadas entre profissionais clínicos na Agenda
BEGIN;

UPDATE public.professionals
SET color = '#E11D48'
WHERE id = '550e8400-e29b-41d4-a716-446655440027' -- Dra. Danielle
  AND LOWER(color) = '#10b981';

UPDATE public.professionals
SET color = '#CA8A04'
WHERE id = '550e8400-e29b-41d4-a716-446655440031' -- Dra. Maíli
  AND LOWER(color) = '#10b981';

UPDATE public.professionals
SET color = '#64748B'
WHERE id = 'f3c4040b-9555-4256-8e09-86f50d29f52d' -- Raia Livre (recurso)
  AND LOWER(color) = '#0ea5e9';

COMMIT;
