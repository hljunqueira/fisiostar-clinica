-- Migração idempotente: Alinha system_users.unit_id dos profissionais à unidade real predominante de atendimento
-- Araranguá | Matriz: 550e8400-e29b-41d4-a716-446655440011
-- Arroio | Filial:    550e8400-e29b-41d4-a716-446655440012

BEGIN;

-- 7 profissionais cujos atendimentos estão em Araranguá | Matriz
UPDATE public.system_users
SET unit_id = '550e8400-e29b-41d4-a716-446655440011'
WHERE role = 'professional'
  AND name IN (
    'Dra. Patrícia de Freitas',
    'Dra. Karen Oliveira',
    'Dr. Gabriel',
    'Dra. Camila',
    'Dra. Jeniffer',
    'Dr. Giovanni',
    'Dra. Danielle'
  );

-- Gilmar Vieira: 3.911 atendimentos em Arroio | Filial
UPDATE public.system_users
SET unit_id = '550e8400-e29b-41d4-a716-446655440012'
WHERE role = 'professional'
  AND name = 'Gilmar Vieira';

COMMIT;
