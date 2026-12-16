-- Migration: Create public.patient_documents for medical certificates (atestados), exams, and patient attachments
-- Follows FisioStar RLS security hardening (authenticated active system users only; zero anon access)

BEGIN;

CREATE TABLE IF NOT EXISTS public.patient_documents (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    patient_id UUID NOT NULL REFERENCES public.patients(id) ON DELETE CASCADE,
    category TEXT NOT NULL CHECK (category IN (
        'aptidao_fisica',
        'afastamento_doenca',
        'pos_cirurgia',
        'laudo_exame',
        'outro'
    )),
    title TEXT NOT NULL,
    notes TEXT,
    document_date DATE NOT NULL DEFAULT CURRENT_DATE,
    valid_until DATE,
    days_off INTEGER CHECK (days_off IS NULL OR days_off >= 0),
    file_path TEXT NOT NULL,
    file_url TEXT,
    file_name TEXT NOT NULL,
    file_type TEXT,
    file_size BIGINT,
    uploaded_by TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_patient_documents_patient_date
    ON public.patient_documents (patient_id, document_date DESC, created_at DESC);

REVOKE ALL ON TABLE public.patient_documents FROM anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.patient_documents TO authenticated;
GRANT ALL ON TABLE public.patient_documents TO service_role;

ALTER TABLE public.patient_documents ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS patient_documents_select_active ON public.patient_documents;
CREATE POLICY patient_documents_select_active
    ON public.patient_documents
    FOR SELECT
    TO authenticated
    USING (public.is_active_system_user());

DROP POLICY IF EXISTS patient_documents_insert_active ON public.patient_documents;
CREATE POLICY patient_documents_insert_active
    ON public.patient_documents
    FOR INSERT
    TO authenticated
    WITH CHECK (public.is_active_system_user());

DROP POLICY IF EXISTS patient_documents_update_active ON public.patient_documents;
CREATE POLICY patient_documents_update_active
    ON public.patient_documents
    FOR UPDATE
    TO authenticated
    USING (public.is_active_system_user())
    WITH CHECK (public.is_active_system_user());

DROP POLICY IF EXISTS patient_documents_delete_active ON public.patient_documents;
CREATE POLICY patient_documents_delete_active
    ON public.patient_documents
    FOR DELETE
    TO authenticated
    USING (public.is_active_system_user());

COMMIT;
