-- ============================================================================
-- FisioStar Clinic - Schedule & Patients Performance Indexes
-- ============================================================================

CREATE INDEX IF NOT EXISTS idx_sessions_unit_date_time
  ON public.sessions (unit_id, date, time);

CREATE INDEX IF NOT EXISTS idx_sessions_prof_date
  ON public.sessions (professional_id, date);

CREATE INDEX IF NOT EXISTS idx_patient_plans_patient_id
  ON public.patient_plans (patient_id);

ANALYZE public.sessions;
ANALYZE public.patients;
ANALYZE public.patient_plans;
