-- =====================================================
-- FisioStar - Limpeza de Agendamentos Duplicados/Triplicados
-- e Índice Único Parcial para Impedir Novas Duplicatas
-- =====================================================

BEGIN;

WITH ranked AS (
  SELECT
    id,
    row_number() OVER (
      PARTITION BY patient_id, professional_id, date, time
      ORDER BY
        CASE status
          WHEN 'Realizada' THEN 1
          WHEN 'Confirmada' THEN 2
          WHEN 'Agendada' THEN 3
          WHEN 'Falta' THEN 4
          ELSE 5
        END ASC,
        COALESCE(signed, false) DESC,
        (CASE WHEN COALESCE(trim(notes), '') <> '' THEN 0 ELSE 1 END) ASC,
        created_at ASC,
        id ASC
    ) AS rn
  FROM public.sessions
  WHERE status <> 'Cancelada'
    AND professional_id IS NOT NULL
)
DELETE FROM public.sessions
WHERE id IN (SELECT id FROM ranked WHERE rn > 1);

CREATE UNIQUE INDEX IF NOT EXISTS uq_sessions_patient_prof_date_time_active
  ON public.sessions (patient_id, professional_id, date, time)
  WHERE status <> 'Cancelada' AND professional_id IS NOT NULL;

COMMIT;
