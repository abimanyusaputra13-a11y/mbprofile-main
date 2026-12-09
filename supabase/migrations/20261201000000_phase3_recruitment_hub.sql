-- ==============================================================================
-- Phase 3 Migration: Recruitment Hub
-- Departemen Manajemen Bisnis ITS (Kantin MB)
-- ==============================================================================
-- Dependencies:
--   - Phase 0 (public.admin_users, public.is_admin())
--   - Phase 1 (public.profiles, public.organization_members, public.has_org_role)
--   - Phase 2 (public.organizations, public.organization_divisions, public.is_organization_admin)
-- ==============================================================================

CREATE OR REPLACE FUNCTION public.phase3_set_updated_at()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$;

-- Helper: can user manage recruitment for org?
CREATE OR REPLACE FUNCTION public.can_manage_org_recruitment(target_org_id UUID)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT public.is_admin()
    OR public.has_org_role(target_org_id, ARRAY['owner', 'administrator', 'recruitment_manager']);
$$;

-- ==============================================================================
-- 1. Recruitment Periods
-- ==============================================================================
CREATE TABLE IF NOT EXISTS public.recruitment_periods (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  banner_url TEXT,
  selection_timeline TEXT,
  application_instructions TEXT,
  faqs JSONB NOT NULL DEFAULT '[]'::jsonb,
  allow_multiple_positions BOOLEAN NOT NULL DEFAULT FALSE,
  registration_open_at TIMESTAMPTZ NOT NULL,
  registration_close_at TIMESTAMPTZ NOT NULL,
  recruitment_status TEXT NOT NULL DEFAULT 'draft' CHECK (
    recruitment_status IN ('draft', 'published', 'closed', 'archived')
  ),
  published_at TIMESTAMPTZ,
  results_published_at TIMESTAMPTZ,
  created_by UUID NOT NULL REFERENCES auth.users(id) ON DELETE RESTRICT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CHECK (registration_close_at > registration_open_at)
);

CREATE INDEX IF NOT EXISTS idx_recruitment_periods_org_status
  ON public.recruitment_periods (organization_id, recruitment_status);

CREATE INDEX IF NOT EXISTS idx_recruitment_periods_dates
  ON public.recruitment_periods (registration_open_at, registration_close_at);

DROP TRIGGER IF EXISTS trigger_recruitment_periods_updated_at ON public.recruitment_periods;
CREATE TRIGGER trigger_recruitment_periods_updated_at
  BEFORE UPDATE ON public.recruitment_periods
  FOR EACH ROW
  EXECUTE FUNCTION public.phase3_set_updated_at();

-- Only verified organizations can publish recruitment periods
CREATE OR REPLACE FUNCTION public.enforce_verified_org_for_recruitment()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_org_verified BOOLEAN;
BEGIN
  IF NEW.recruitment_status = 'published' THEN
    SELECT (verification_status = 'verified')
    INTO v_org_verified
    FROM public.organizations
    WHERE id = NEW.organization_id;

    IF NOT COALESCE(v_org_verified, FALSE) THEN
      RAISE EXCEPTION 'Only verified organizations can publish recruitment periods';
    END IF;

    IF NEW.published_at IS NULL THEN
      NEW.published_at = NOW();
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trigger_enforce_verified_org_recruitment ON public.recruitment_periods;
CREATE TRIGGER trigger_enforce_verified_org_recruitment
  BEFORE INSERT OR UPDATE ON public.recruitment_periods
  FOR EACH ROW
  EXECUTE FUNCTION public.enforce_verified_org_for_recruitment();

-- ==============================================================================
-- 2. Recruitment Positions
-- ==============================================================================
CREATE TABLE IF NOT EXISTS public.recruitment_positions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  recruitment_period_id UUID NOT NULL REFERENCES public.recruitment_periods(id) ON DELETE CASCADE,
  division_id UUID REFERENCES public.organization_divisions(id) ON DELETE SET NULL,
  title TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  requirements TEXT NOT NULL DEFAULT '',
  quota INTEGER CHECK (quota IS NULL OR quota > 0),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_recruitment_positions_period
  ON public.recruitment_positions (recruitment_period_id);

DROP TRIGGER IF EXISTS trigger_recruitment_positions_updated_at ON public.recruitment_positions;
CREATE TRIGGER trigger_recruitment_positions_updated_at
  BEFORE UPDATE ON public.recruitment_positions
  FOR EACH ROW
  EXECUTE FUNCTION public.phase3_set_updated_at();

-- ==============================================================================
-- 3. Recruitment Requirements (Period-Level Eligibility)
-- ==============================================================================
CREATE TABLE IF NOT EXISTS public.recruitment_requirements (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  recruitment_period_id UUID NOT NULL REFERENCES public.recruitment_periods(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  is_mandatory BOOLEAN NOT NULL DEFAULT TRUE,
  sort_order INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_recruitment_requirements_period
  ON public.recruitment_requirements (recruitment_period_id, sort_order);

-- ==============================================================================
-- 4. Custom Application Form Questions
-- ==============================================================================
CREATE TABLE IF NOT EXISTS public.recruitment_questions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  recruitment_period_id UUID NOT NULL REFERENCES public.recruitment_periods(id) ON DELETE CASCADE,
  question_text TEXT NOT NULL,
  question_type TEXT NOT NULL CHECK (
    question_type IN ('short_text', 'long_text', 'single_choice', 'multiple_choice', 'date', 'file_upload')
  ),
  options JSONB NOT NULL DEFAULT '[]'::jsonb,
  is_required BOOLEAN NOT NULL DEFAULT TRUE,
  sort_order INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_recruitment_questions_period
  ON public.recruitment_questions (recruitment_period_id, sort_order);

-- ==============================================================================
-- 5. Recruitment Selection Stages & Reviewer Assignments
-- ==============================================================================
CREATE TABLE IF NOT EXISTS public.recruitment_stages (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  recruitment_period_id UUID NOT NULL REFERENCES public.recruitment_periods(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  sequence_order INTEGER NOT NULL DEFAULT 1,
  start_date TIMESTAMPTZ,
  end_date TIMESTAMPTZ,
  applicant_visible_status TEXT NOT NULL DEFAULT 'Terjadwal',
  is_published BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_recruitment_stages_period
  ON public.recruitment_stages (recruitment_period_id, sequence_order);

DROP TRIGGER IF EXISTS trigger_recruitment_stages_updated_at ON public.recruitment_stages;
CREATE TRIGGER trigger_recruitment_stages_updated_at
  BEFORE UPDATE ON public.recruitment_stages
  FOR EACH ROW
  EXECUTE FUNCTION public.phase3_set_updated_at();

CREATE TABLE IF NOT EXISTS public.recruitment_stage_assignments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  recruitment_stage_id UUID NOT NULL REFERENCES public.recruitment_stages(id) ON DELETE CASCADE,
  reviewer_user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  assigned_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (recruitment_stage_id, reviewer_user_id)
);

-- ==============================================================================
-- 6. Applications & Answers & Private Documents
-- ==============================================================================
CREATE TABLE IF NOT EXISTS public.applications (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  recruitment_period_id UUID NOT NULL REFERENCES public.recruitment_periods(id) ON DELETE CASCADE,
  position_id UUID NOT NULL REFERENCES public.recruitment_positions(id) ON DELETE CASCADE,
  applicant_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  application_number TEXT NOT NULL UNIQUE,
  current_status TEXT NOT NULL DEFAULT 'submitted' CHECK (
    current_status IN (
      'draft',
      'submitted',
      'in_review',
      'shortlisted',
      'interview',
      'accepted',
      'rejected',
      'withdrawn'
    )
  ),
  final_result_published BOOLEAN NOT NULL DEFAULT FALSE,
  submitted_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Prevent duplicate active application to the same position
CREATE UNIQUE INDEX IF NOT EXISTS idx_applications_unique_position_applicant
  ON public.applications (position_id, applicant_id)
  WHERE current_status <> 'withdrawn';

CREATE INDEX IF NOT EXISTS idx_applications_period_status
  ON public.applications (recruitment_period_id, current_status);

CREATE INDEX IF NOT EXISTS idx_applications_applicant
  ON public.applications (applicant_id, created_at DESC);

DROP TRIGGER IF EXISTS trigger_applications_updated_at ON public.applications;
CREATE TRIGGER trigger_applications_updated_at
  BEFORE UPDATE ON public.applications
  FOR EACH ROW
  EXECUTE FUNCTION public.phase3_set_updated_at();

CREATE TABLE IF NOT EXISTS public.application_answers (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  application_id UUID NOT NULL REFERENCES public.applications(id) ON DELETE CASCADE,
  question_id UUID NOT NULL REFERENCES public.recruitment_questions(id) ON DELETE CASCADE,
  answer_text TEXT,
  answer_json JSONB,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (application_id, question_id)
);

CREATE TABLE IF NOT EXISTS public.application_documents (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  application_id UUID NOT NULL REFERENCES public.applications(id) ON DELETE CASCADE,
  question_id UUID REFERENCES public.recruitment_questions(id) ON DELETE SET NULL,
  document_label TEXT NOT NULL DEFAULT 'Dokumen Pendaftaran',
  file_path TEXT NOT NULL,
  file_name TEXT NOT NULL,
  mime_type TEXT NOT NULL,
  file_size_bytes INTEGER NOT NULL,
  uploaded_by UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ==============================================================================
-- 7. Stage Progress, Immutable Status History & Internal Reviews
-- ==============================================================================
CREATE TABLE IF NOT EXISTS public.application_stage_progress (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  application_id UUID NOT NULL REFERENCES public.applications(id) ON DELETE CASCADE,
  stage_id UUID NOT NULL REFERENCES public.recruitment_stages(id) ON DELETE CASCADE,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (
    status IN ('pending', 'in_progress', 'passed', 'failed', 'skipped')
  ),
  applicant_message TEXT,
  schedule_at TIMESTAMPTZ,
  location_or_link TEXT,
  is_published BOOLEAN NOT NULL DEFAULT TRUE,
  updated_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (application_id, stage_id)
);

-- Append-only immutable history
CREATE TABLE IF NOT EXISTS public.application_status_history (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  application_id UUID NOT NULL REFERENCES public.applications(id) ON DELETE CASCADE,
  previous_status TEXT,
  new_status TEXT NOT NULL,
  updated_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  public_explanation TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_app_status_history_app_id
  ON public.application_status_history (application_id, created_at DESC);

-- Prevent updates or deletes on immutable history
CREATE OR REPLACE FUNCTION public.prevent_status_history_mutation()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  RAISE EXCEPTION 'application_status_history is append-only and cannot be modified or deleted';
END;
$$;

DROP TRIGGER IF EXISTS trigger_immutable_status_history ON public.application_status_history;
CREATE TRIGGER trigger_immutable_status_history
  BEFORE UPDATE OR DELETE ON public.application_status_history
  FOR EACH ROW
  EXECUTE FUNCTION public.prevent_status_history_mutation();

-- Internal reviewer notes (NEVER exposed to applicants or public)
CREATE TABLE IF NOT EXISTS public.application_reviews (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  application_id UUID NOT NULL REFERENCES public.applications(id) ON DELETE CASCADE,
  stage_id UUID REFERENCES public.recruitment_stages(id) ON DELETE SET NULL,
  reviewer_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  internal_notes TEXT NOT NULL DEFAULT '',
  score NUMERIC(5,2),
  recommendation TEXT CHECK (
    recommendation IS NULL OR recommendation IN ('strong_yes', 'yes', 'neutral', 'no')
  ),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_application_reviews_app_id
  ON public.application_reviews (application_id, created_at DESC);

DROP TRIGGER IF EXISTS trigger_application_reviews_updated_at ON public.application_reviews;
CREATE TRIGGER trigger_application_reviews_updated_at
  BEFORE UPDATE ON public.application_reviews
  FOR EACH ROW
  EXECUTE FUNCTION public.phase3_set_updated_at();

-- ==============================================================================
-- 8. In-App Notifications (Deduplicated)
-- ==============================================================================
CREATE TABLE IF NOT EXISTS public.notifications (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  type TEXT NOT NULL,
  title TEXT NOT NULL,
  message TEXT NOT NULL,
  link_url TEXT,
  dedupe_key TEXT UNIQUE,
  is_read BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_notifications_user_unread
  ON public.notifications (user_id, is_read, created_at DESC);

-- ==============================================================================
-- 9. Atomic Submission & Status Transition RPCs
-- ==============================================================================
CREATE OR REPLACE FUNCTION public.submit_recruitment_application(
  p_period_id UUID,
  p_position_id UUID,
  p_answers JSONB DEFAULT '[]'::jsonb
)
RETURNS UUID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_user_id UUID := auth.uid();
  v_period public.recruitment_periods%ROWTYPE;
  v_position_exists BOOLEAN;
  v_existing_count INTEGER;
  v_app_id UUID;
  v_app_num TEXT;
  v_ans JSONB;
BEGIN
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Authentication required';
  END IF;

  SELECT *
  INTO v_period
  FROM public.recruitment_periods
  WHERE id = p_period_id
  FOR SHARE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Periode rekrutmen tidak ditemukan.';
  END IF;

  IF v_period.recruitment_status <> 'published' THEN
    RAISE EXCEPTION 'Rekrutmen sedang tidak dibuka.';
  END IF;

  IF NOW() < v_period.registration_open_at THEN
    RAISE EXCEPTION 'Pendaftaran belum dibuka.';
  END IF;

  IF NOW() > v_period.registration_close_at THEN
    RAISE EXCEPTION 'Batas waktu pendaftaran telah berakhir.';
  END IF;

  SELECT EXISTS (
    SELECT 1
    FROM public.recruitment_positions
    WHERE id = p_position_id AND recruitment_period_id = p_period_id
  ) INTO v_position_exists;

  IF NOT v_position_exists THEN
    RAISE EXCEPTION 'Posisi yang dipilih tidak valid untuk periode ini.';
  END IF;

  IF NOT v_period.allow_multiple_positions THEN
    SELECT COUNT(*)
    INTO v_existing_count
    FROM public.applications
    WHERE recruitment_period_id = p_period_id
      AND applicant_id = v_user_id
      AND current_status <> 'withdrawn';

    IF v_existing_count > 0 THEN
      RAISE EXCEPTION 'Periode rekrutmen ini hanya mengizinkan satu pendaftaran aktif per mahasiswa.';
    END IF;
  END IF;

  v_app_num := 'APP-' || to_char(NOW(), 'YYYYMMDD') || '-' || upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 6));

  INSERT INTO public.applications (
    recruitment_period_id,
    position_id,
    applicant_id,
    application_number,
    current_status,
    submitted_at
  )
  VALUES (
    p_period_id,
    p_position_id,
    v_user_id,
    v_app_num,
    'submitted',
    NOW()
  )
  RETURNING id INTO v_app_id;

  FOR v_ans IN SELECT * FROM jsonb_array_elements(COALESCE(p_answers, '[]'::jsonb))
  LOOP
    INSERT INTO public.application_answers (
      application_id,
      question_id,
      answer_text,
      answer_json
    )
    VALUES (
      v_app_id,
      (v_ans ->> 'question_id')::uuid,
      v_ans ->> 'answer_text',
      v_ans -> 'answer_json'
    )
    ON CONFLICT (application_id, question_id) DO UPDATE
    SET answer_text = EXCLUDED.answer_text,
        answer_json = EXCLUDED.answer_json,
        updated_at = NOW();
  END LOOP;

  INSERT INTO public.application_status_history (
    application_id,
    previous_status,
    new_status,
    updated_by,
    public_explanation
  )
  VALUES (
    v_app_id,
    NULL,
    'submitted',
    v_user_id,
    'Lamaran berhasil dikirim dan menunggu peninjauan awal.'
  );

  INSERT INTO public.notifications (
    user_id,
    type,
    title,
    message,
    link_url,
    dedupe_key
  )
  VALUES (
    v_user_id,
    'application_submitted',
    'Lamaran Berhasil Dikirim',
    'Lamaran Anda (' || v_app_num || ') untuk "' || v_period.title || '" telah diterima.',
    '/dashboard/aplikasi/' || v_app_id::text,
    'app_submitted:' || v_app_id::text
  )
  ON CONFLICT (dedupe_key) DO NOTHING;

  RETURN v_app_id;
END;
$$;

CREATE OR REPLACE FUNCTION public.transition_application_status(
  p_application_id UUID,
  p_new_status TEXT,
  p_public_explanation TEXT DEFAULT NULL
)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_actor_id UUID := auth.uid();
  v_app public.applications%ROWTYPE;
  v_org_id UUID;
  v_period_title TEXT;
  v_prev_status TEXT;
BEGIN
  IF v_actor_id IS NULL THEN
    RAISE EXCEPTION 'Authentication required';
  END IF;

  SELECT a.*, rp.organization_id, rp.title
  INTO v_app.id, v_app.recruitment_period_id, v_app.position_id, v_app.applicant_id,
       v_app.application_number, v_app.current_status, v_app.final_result_published,
       v_app.submitted_at, v_app.created_at, v_app.updated_at, v_org_id, v_period_title
  FROM public.applications a
  JOIN public.recruitment_periods rp ON rp.id = a.recruitment_period_id
  WHERE a.id = p_application_id
  FOR UPDATE OF a;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Lamaran tidak ditemukan.';
  END IF;

  IF NOT public.can_manage_org_recruitment(v_org_id) THEN
    RAISE EXCEPTION 'Anda tidak memiliki izin untuk mengubah status lamaran ini.';
  END IF;

  v_prev_status := v_app.current_status;
  IF v_prev_status = p_new_status THEN
    RETURN;
  END IF;

  UPDATE public.applications
  SET current_status = p_new_status,
      updated_at = NOW()
  WHERE id = p_application_id;

  INSERT INTO public.application_status_history (
    application_id,
    previous_status,
    new_status,
    updated_by,
    public_explanation
  )
  VALUES (
    p_application_id,
    v_prev_status,
    p_new_status,
    v_actor_id,
    p_public_explanation
  );

  INSERT INTO public.notifications (
    user_id,
    type,
    title,
    message,
    link_url,
    dedupe_key
  )
  VALUES (
    v_app.applicant_id,
    'application_status_updated',
    'Pembaruan Status Lamaran',
    'Status lamaran ' || v_app.application_number || ' pada "' || v_period_title || '" diperbarui menjadi ' || p_new_status || '.',
    '/dashboard/aplikasi/' || p_application_id::text,
    'status:' || p_application_id::text || ':' || v_prev_status || '->' || p_new_status
  )
  ON CONFLICT (dedupe_key) DO NOTHING;
END;
$$;

-- ==============================================================================
-- 10. Row Level Security (RLS) Policies
-- ==============================================================================
CREATE OR REPLACE FUNCTION public.is_published_recruitment(target_period_id UUID)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.recruitment_periods rp
    JOIN public.organizations o ON o.id = rp.organization_id
    WHERE rp.id = target_period_id
      AND rp.recruitment_status IN ('published', 'closed')
      AND o.verification_status = 'verified'
      AND o.publication_status = 'published'
  );
$$;

-- 10A. recruitment_periods
ALTER TABLE public.recruitment_periods ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Public views published recruitments; org members view own" ON public.recruitment_periods;
CREATE POLICY "Public views published recruitments; org members view own"
  ON public.recruitment_periods
  FOR SELECT
  TO anon, authenticated
  USING (
    public.is_published_recruitment(id)
    OR public.can_manage_org_recruitment(organization_id)
    OR public.is_organization_member(organization_id)
  );

DROP POLICY IF EXISTS "Recruitment managers manage periods" ON public.recruitment_periods;
CREATE POLICY "Recruitment managers manage periods"
  ON public.recruitment_periods
  FOR ALL
  TO authenticated
  USING (public.can_manage_org_recruitment(organization_id))
  WITH CHECK (public.can_manage_org_recruitment(organization_id));

-- 10B. recruitment_positions, requirements, questions, stages
ALTER TABLE public.recruitment_positions ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Public views published positions; org manages"
  ON public.recruitment_positions FOR SELECT TO anon, authenticated
  USING (
    public.is_published_recruitment(recruitment_period_id)
    OR EXISTS (
      SELECT 1 FROM public.recruitment_periods rp
      WHERE rp.id = recruitment_period_id AND public.can_manage_org_recruitment(rp.organization_id)
    )
  );
CREATE POLICY "Org recruitment managers edit positions"
  ON public.recruitment_positions FOR ALL TO authenticated
  USING (EXISTS (SELECT 1 FROM public.recruitment_periods rp WHERE rp.id = recruitment_period_id AND public.can_manage_org_recruitment(rp.organization_id)))
  WITH CHECK (EXISTS (SELECT 1 FROM public.recruitment_periods rp WHERE rp.id = recruitment_period_id AND public.can_manage_org_recruitment(rp.organization_id)));

ALTER TABLE public.recruitment_requirements ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Public views published requirements; org manages"
  ON public.recruitment_requirements FOR SELECT TO anon, authenticated
  USING (
    public.is_published_recruitment(recruitment_period_id)
    OR EXISTS (
      SELECT 1 FROM public.recruitment_periods rp
      WHERE rp.id = recruitment_period_id AND public.can_manage_org_recruitment(rp.organization_id)
    )
  );
CREATE POLICY "Org recruitment managers edit requirements"
  ON public.recruitment_requirements FOR ALL TO authenticated
  USING (EXISTS (SELECT 1 FROM public.recruitment_periods rp WHERE rp.id = recruitment_period_id AND public.can_manage_org_recruitment(rp.organization_id)))
  WITH CHECK (EXISTS (SELECT 1 FROM public.recruitment_periods rp WHERE rp.id = recruitment_period_id AND public.can_manage_org_recruitment(rp.organization_id)));

ALTER TABLE public.recruitment_questions ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Public views published questions; org manages"
  ON public.recruitment_questions FOR SELECT TO anon, authenticated
  USING (
    public.is_published_recruitment(recruitment_period_id)
    OR EXISTS (
      SELECT 1 FROM public.recruitment_periods rp
      WHERE rp.id = recruitment_period_id AND public.can_manage_org_recruitment(rp.organization_id)
    )
  );
CREATE POLICY "Org recruitment managers edit questions"
  ON public.recruitment_questions FOR ALL TO authenticated
  USING (EXISTS (SELECT 1 FROM public.recruitment_periods rp WHERE rp.id = recruitment_period_id AND public.can_manage_org_recruitment(rp.organization_id)))
  WITH CHECK (EXISTS (SELECT 1 FROM public.recruitment_periods rp WHERE rp.id = recruitment_period_id AND public.can_manage_org_recruitment(rp.organization_id)));

ALTER TABLE public.recruitment_stages ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Public views published stages; org manages"
  ON public.recruitment_stages FOR SELECT TO anon, authenticated
  USING (
    (is_published = TRUE AND public.is_published_recruitment(recruitment_period_id))
    OR EXISTS (
      SELECT 1 FROM public.recruitment_periods rp
      WHERE rp.id = recruitment_period_id AND public.can_manage_org_recruitment(rp.organization_id)
    )
  );
CREATE POLICY "Org recruitment managers edit stages"
  ON public.recruitment_stages FOR ALL TO authenticated
  USING (EXISTS (SELECT 1 FROM public.recruitment_periods rp WHERE rp.id = recruitment_period_id AND public.can_manage_org_recruitment(rp.organization_id)))
  WITH CHECK (EXISTS (SELECT 1 FROM public.recruitment_periods rp WHERE rp.id = recruitment_period_id AND public.can_manage_org_recruitment(rp.organization_id)));

ALTER TABLE public.recruitment_stage_assignments ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Org recruitment managers manage stage assignments"
  ON public.recruitment_stage_assignments FOR ALL TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.recruitment_stages rs
      JOIN public.recruitment_periods rp ON rp.id = rs.recruitment_period_id
      WHERE rs.id = recruitment_stage_id AND public.can_manage_org_recruitment(rp.organization_id)
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.recruitment_stages rs
      JOIN public.recruitment_periods rp ON rp.id = rs.recruitment_period_id
      WHERE rs.id = recruitment_stage_id AND public.can_manage_org_recruitment(rp.organization_id)
    )
  );

-- 10C. applications (strictly private to applicant + org recruitment managers + platform admin)
ALTER TABLE public.applications ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Applicants view own; org reviewers view org applications"
  ON public.applications FOR SELECT TO authenticated
  USING (
    applicant_id = auth.uid()
    OR EXISTS (
      SELECT 1 FROM public.recruitment_periods rp
      WHERE rp.id = recruitment_period_id AND public.can_manage_org_recruitment(rp.organization_id)
    )
  );

CREATE POLICY "Applicants can withdraw own application"
  ON public.applications FOR UPDATE TO authenticated
  USING (applicant_id = auth.uid())
  WITH CHECK (applicant_id = auth.uid() AND current_status = 'withdrawn');

CREATE POLICY "Org reviewers manage applications"
  ON public.applications FOR UPDATE TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.recruitment_periods rp
      WHERE rp.id = recruitment_period_id AND public.can_manage_org_recruitment(rp.organization_id)
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.recruitment_periods rp
      WHERE rp.id = recruitment_period_id AND public.can_manage_org_recruitment(rp.organization_id)
    )
  );

-- 10D. application_answers & application_documents
ALTER TABLE public.application_answers ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Applicant or org reviewers view answers"
  ON public.application_answers FOR SELECT TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.applications a
      JOIN public.recruitment_periods rp ON rp.id = a.recruitment_period_id
      WHERE a.id = application_id
        AND (a.applicant_id = auth.uid() OR public.can_manage_org_recruitment(rp.organization_id))
    )
  );

ALTER TABLE public.application_documents ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Applicant or org reviewers view documents"
  ON public.application_documents FOR SELECT TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.applications a
      JOIN public.recruitment_periods rp ON rp.id = a.recruitment_period_id
      WHERE a.id = application_id
        AND (a.applicant_id = auth.uid() OR public.can_manage_org_recruitment(rp.organization_id))
    )
  );
CREATE POLICY "Applicant inserts own documents"
  ON public.application_documents FOR INSERT TO authenticated
  WITH CHECK (
    uploaded_by = auth.uid()
    AND EXISTS (
      SELECT 1 FROM public.applications a
      WHERE a.id = application_id AND a.applicant_id = auth.uid()
    )
  );

-- 10E. application_stage_progress & application_status_history
ALTER TABLE public.application_stage_progress ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Applicant views published stage progress; org manages"
  ON public.application_stage_progress FOR SELECT TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.applications a
      JOIN public.recruitment_periods rp ON rp.id = a.recruitment_period_id
      WHERE a.id = application_id
        AND ((a.applicant_id = auth.uid() AND is_published = TRUE) OR public.can_manage_org_recruitment(rp.organization_id))
    )
  );
CREATE POLICY "Org reviewers manage stage progress"
  ON public.application_stage_progress FOR ALL TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.applications a
      JOIN public.recruitment_periods rp ON rp.id = a.recruitment_period_id
      WHERE a.id = application_id AND public.can_manage_org_recruitment(rp.organization_id)
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.applications a
      JOIN public.recruitment_periods rp ON rp.id = a.recruitment_period_id
      WHERE a.id = application_id AND public.can_manage_org_recruitment(rp.organization_id)
    )
  );

ALTER TABLE public.application_status_history ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Applicant or org reviewers view status history"
  ON public.application_status_history FOR SELECT TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.applications a
      JOIN public.recruitment_periods rp ON rp.id = a.recruitment_period_id
      WHERE a.id = application_id
        AND (a.applicant_id = auth.uid() OR public.can_manage_org_recruitment(rp.organization_id))
    )
  );

-- 10F. application_reviews (INTERNAL ONLY — applicants NEVER have SELECT)
ALTER TABLE public.application_reviews ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Only org reviewers view and write internal reviews"
  ON public.application_reviews FOR ALL TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.applications a
      JOIN public.recruitment_periods rp ON rp.id = a.recruitment_period_id
      WHERE a.id = application_id AND public.can_manage_org_recruitment(rp.organization_id)
    )
  )
  WITH CHECK (
    reviewer_id = auth.uid()
    AND EXISTS (
      SELECT 1 FROM public.applications a
      JOIN public.recruitment_periods rp ON rp.id = a.recruitment_period_id
      WHERE a.id = application_id AND public.can_manage_org_recruitment(rp.organization_id)
    )
  );

-- 10G. notifications
ALTER TABLE public.notifications ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Users view and mark own notifications"
  ON public.notifications FOR SELECT TO authenticated
  USING (user_id = auth.uid());
CREATE POLICY "Users update own notifications"
  ON public.notifications FOR UPDATE TO authenticated
  USING (user_id = auth.uid())
  WITH CHECK (user_id = auth.uid());

-- ==============================================================================
-- 11. Private Storage Bucket for Recruitment Documents
-- ==============================================================================
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'recruitment-documents',
  'recruitment-documents',
  FALSE,
  10485760,
  ARRAY['application/pdf', 'image/jpeg', 'image/png', 'image/webp']
)
ON CONFLICT (id) DO NOTHING;

DROP POLICY IF EXISTS "Applicants upload own recruitment docs" ON storage.objects;
CREATE POLICY "Applicants upload own recruitment docs"
  ON storage.objects FOR INSERT TO authenticated
  WITH CHECK (
    bucket_id = 'recruitment-documents'
    AND (storage.foldername(name))[1] = auth.uid()::text
  );

DROP POLICY IF EXISTS "Applicants and authorized reviewers read recruitment docs" ON storage.objects;
CREATE POLICY "Applicants and authorized reviewers read recruitment docs"
  ON storage.objects FOR SELECT TO authenticated
  USING (
    bucket_id = 'recruitment-documents'
    AND (
      public.is_admin()
      OR (storage.foldername(name))[1] = auth.uid()::text
      OR EXISTS (
        SELECT 1
        FROM public.application_documents ad
        JOIN public.applications a ON a.id = ad.application_id
        JOIN public.recruitment_periods rp ON rp.id = a.recruitment_period_id
        WHERE ad.file_path = name
          AND public.can_manage_org_recruitment(rp.organization_id)
      )
    )
  );

