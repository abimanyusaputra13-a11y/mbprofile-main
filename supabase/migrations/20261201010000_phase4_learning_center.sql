-- ==============================================================================
-- Phase 4 Migration: Learning Center (Free Organization-Powered Courses)
-- Departemen Manajemen Bisnis ITS (Kantin MB)
-- ==============================================================================
-- Dependencies:
--   - Phase 0 (public.is_admin())
--   - Phase 1 (public.has_org_role())
--   - Phase 2 (public.organizations)
-- ==============================================================================

CREATE OR REPLACE FUNCTION public.phase4_set_updated_at()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION public.can_manage_org_learning(target_org_id UUID)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT public.is_admin()
    OR public.has_org_role(target_org_id, ARRAY['owner', 'administrator', 'learning_manager']);
$$;

-- ==============================================================================
-- 1. Learning Categories
-- ==============================================================================
CREATE TABLE IF NOT EXISTS public.learning_categories (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL UNIQUE,
  slug TEXT NOT NULL UNIQUE,
  description TEXT NOT NULL DEFAULT '',
  sort_order INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

INSERT INTO public.learning_categories (name, slug, description, sort_order)
VALUES
  ('Manajemen & Strategi', 'manajemen-strategi', 'Strategi bisnis, operasional, dan tata kelola organisasi.', 1),
  ('Pemasaran Digital', 'pemasaran-digital', 'Branding, media sosial, riset pasar, dan growth marketing.', 2),
  ('Keuangan & Investasi', 'keuangan-investasi', 'Akuntansi dasar, manajemen keuangan, dan analisis investasi.', 3),
  ('Riset & Analisis Data', 'riset-analisis-data', 'Metodologi riset, statistika bisnis, dan visualisasi data.', 4),
  ('Kepemimpinan & Organisasi', 'kepemimpinan-organisasi', 'Pengembangan SDM, komunikasi efektif, dan manajemen tim.', 5),
  ('Pengembangan Karier', 'pengembangan-karier', 'Persiapan karier, studi kasus, dan keterampilan profesional.', 6)
ON CONFLICT (slug) DO NOTHING;

-- ==============================================================================
-- 2. Learning Courses (MVP: strictly FREE access_type)
-- ==============================================================================
CREATE TABLE IF NOT EXISTS public.learning_courses (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  category_id UUID REFERENCES public.learning_categories(id) ON DELETE SET NULL,
  title TEXT NOT NULL,
  slug TEXT NOT NULL UNIQUE,
  short_description TEXT NOT NULL DEFAULT '',
  full_description TEXT NOT NULL DEFAULT '',
  learning_objectives TEXT NOT NULL DEFAULT '',
  thumbnail_url TEXT,
  difficulty_level TEXT NOT NULL DEFAULT 'beginner' CHECK (
    difficulty_level IN ('beginner', 'intermediate', 'advanced')
  ),
  estimated_duration TEXT NOT NULL DEFAULT '1 Jam',
  publication_status TEXT NOT NULL DEFAULT 'draft' CHECK (
    publication_status IN ('draft', 'pending_review', 'published', 'rejected', 'archived')
  ),
  rejection_reason TEXT,
  access_type TEXT NOT NULL DEFAULT 'free' CHECK (access_type = 'free'),
  enrollment_count INTEGER NOT NULL DEFAULT 0,
  created_by UUID NOT NULL REFERENCES auth.users(id) ON DELETE RESTRICT,
  published_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_learning_courses_org_status
  ON public.learning_courses (organization_id, publication_status);

CREATE INDEX IF NOT EXISTS idx_learning_courses_pub_popular
  ON public.learning_courses (publication_status, enrollment_count DESC, published_at DESC);

DROP TRIGGER IF EXISTS trigger_learning_courses_updated_at ON public.learning_courses;
CREATE TRIGGER trigger_learning_courses_updated_at
  BEFORE UPDATE ON public.learning_courses
  FOR EACH ROW
  EXECUTE FUNCTION public.phase4_set_updated_at();

-- Enforce verified organization & moderation workflow
CREATE OR REPLACE FUNCTION public.enforce_learning_course_publication_rules()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_org_verified BOOLEAN;
BEGIN
  IF NEW.publication_status IN ('pending_review', 'published') THEN
    SELECT (verification_status = 'verified')
    INTO v_org_verified
    FROM public.organizations
    WHERE id = NEW.organization_id;

    IF NOT COALESCE(v_org_verified, FALSE) THEN
      RAISE EXCEPTION 'Only verified organizations can submit or publish courses';
    END IF;
  END IF;

  -- Non-platform-admins cannot self-approve to published
  IF auth.uid() IS NOT NULL AND NOT public.is_admin() THEN
    IF NEW.publication_status = 'published' AND (TG_OP = 'INSERT' OR OLD.publication_status <> 'published') THEN
      RAISE EXCEPTION 'Courses must be approved by a platform administrator before publishing';
    END IF;
    IF NEW.publication_status = 'rejected' THEN
      RAISE EXCEPTION 'Only platform administrators can reject courses';
    END IF;
  END IF;

  IF NEW.publication_status = 'published' AND NEW.published_at IS NULL THEN
    NEW.published_at = NOW();
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trigger_enforce_learning_publication ON public.learning_courses;
CREATE TRIGGER trigger_enforce_learning_publication
  BEFORE INSERT OR UPDATE ON public.learning_courses
  FOR EACH ROW
  EXECUTE FUNCTION public.enforce_learning_course_publication_rules();

-- ==============================================================================
-- 3. Learning Sections & Videos
-- ==============================================================================
CREATE TABLE IF NOT EXISTS public.learning_sections (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  course_id UUID NOT NULL REFERENCES public.learning_courses(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  sort_order INTEGER NOT NULL DEFAULT 1,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_learning_sections_course
  ON public.learning_sections (course_id, sort_order);

DROP TRIGGER IF EXISTS trigger_learning_sections_updated_at ON public.learning_sections;
CREATE TRIGGER trigger_learning_sections_updated_at
  BEFORE UPDATE ON public.learning_sections
  FOR EACH ROW
  EXECUTE FUNCTION public.phase4_set_updated_at();

CREATE TABLE IF NOT EXISTS public.learning_videos (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  section_id UUID NOT NULL REFERENCES public.learning_sections(id) ON DELETE CASCADE,
  course_id UUID NOT NULL REFERENCES public.learning_courses(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  video_provider TEXT NOT NULL CHECK (
    video_provider IN ('youtube', 'supabase_storage', 'external_url')
  ),
  video_source TEXT NOT NULL,
  storage_path TEXT,
  duration_seconds INTEGER CHECK (duration_seconds IS NULL OR duration_seconds >= 0),
  mime_type TEXT,
  file_size_bytes INTEGER,
  is_preview BOOLEAN NOT NULL DEFAULT FALSE,
  sort_order INTEGER NOT NULL DEFAULT 1,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_learning_videos_section
  ON public.learning_videos (section_id, sort_order);

CREATE INDEX IF NOT EXISTS idx_learning_videos_course
  ON public.learning_videos (course_id, sort_order);

DROP TRIGGER IF EXISTS trigger_learning_videos_updated_at ON public.learning_videos;
CREATE TRIGGER trigger_learning_videos_updated_at
  BEFORE UPDATE ON public.learning_videos
  FOR EACH ROW
  EXECUTE FUNCTION public.phase4_set_updated_at();

-- ==============================================================================
-- 4. Learning Enrollments, Progress & Reviews
-- ==============================================================================
CREATE TABLE IF NOT EXISTS public.learning_enrollments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  course_id UUID NOT NULL REFERENCES public.learning_courses(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  enrolled_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  last_accessed_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  completed_at TIMESTAMPTZ,
  UNIQUE (course_id, user_id)
);

CREATE INDEX IF NOT EXISTS idx_learning_enrollments_user
  ON public.learning_enrollments (user_id, last_accessed_at DESC);

CREATE OR REPLACE FUNCTION public.increment_learning_enrollment_count()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  UPDATE public.learning_courses
  SET enrollment_count = enrollment_count + 1
  WHERE id = NEW.course_id;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trigger_increment_enrollment_count ON public.learning_enrollments;
CREATE TRIGGER trigger_increment_enrollment_count
  AFTER INSERT ON public.learning_enrollments
  FOR EACH ROW
  EXECUTE FUNCTION public.increment_learning_enrollment_count();

CREATE TABLE IF NOT EXISTS public.learning_progress (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  enrollment_id UUID NOT NULL REFERENCES public.learning_enrollments(id) ON DELETE CASCADE,
  course_id UUID NOT NULL REFERENCES public.learning_courses(id) ON DELETE CASCADE,
  video_id UUID NOT NULL REFERENCES public.learning_videos(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  is_completed BOOLEAN NOT NULL DEFAULT FALSE,
  watched_seconds INTEGER NOT NULL DEFAULT 0,
  last_position_seconds INTEGER NOT NULL DEFAULT 0,
  completed_at TIMESTAMPTZ,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (enrollment_id, video_id)
);

CREATE INDEX IF NOT EXISTS idx_learning_progress_user_course
  ON public.learning_progress (user_id, course_id);

CREATE TABLE IF NOT EXISTS public.learning_reviews (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  course_id UUID NOT NULL REFERENCES public.learning_courses(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  rating SMALLINT NOT NULL CHECK (rating BETWEEN 1 AND 5),
  comment TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (course_id, user_id)
);

-- ==============================================================================
-- 5. Row Level Security (RLS)
-- ==============================================================================
CREATE OR REPLACE FUNCTION public.is_published_learning_course(target_course_id UUID)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.learning_courses lc
    JOIN public.organizations o ON o.id = lc.organization_id
    WHERE lc.id = target_course_id
      AND lc.publication_status = 'published'
      AND o.verification_status = 'verified'
      AND o.publication_status = 'published'
  );
$$;

-- Categories: public read
ALTER TABLE public.learning_categories ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Public reads learning categories"
  ON public.learning_categories FOR SELECT TO anon, authenticated USING (TRUE);

-- Courses
ALTER TABLE public.learning_courses ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Public views published courses; org learning managers view own"
  ON public.learning_courses FOR SELECT TO anon, authenticated
  USING (
    public.is_published_learning_course(id)
    OR public.can_manage_org_learning(organization_id)
  );
CREATE POLICY "Org learning managers manage courses"
  ON public.learning_courses FOR ALL TO authenticated
  USING (public.can_manage_org_learning(organization_id))
  WITH CHECK (public.can_manage_org_learning(organization_id));

-- Sections
ALTER TABLE public.learning_sections ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Public views sections of published courses; org manages"
  ON public.learning_sections FOR SELECT TO anon, authenticated
  USING (
    public.is_published_learning_course(course_id)
    OR EXISTS (
      SELECT 1 FROM public.learning_courses lc
      WHERE lc.id = course_id AND public.can_manage_org_learning(lc.organization_id)
    )
  );
CREATE POLICY "Org learning managers edit sections"
  ON public.learning_sections FOR ALL TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.learning_courses lc
      WHERE lc.id = course_id AND public.can_manage_org_learning(lc.organization_id)
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.learning_courses lc
      WHERE lc.id = course_id AND public.can_manage_org_learning(lc.organization_id)
    )
  );

-- Videos (metadata visible on outline, playback URL protected for enrolled or preview or org managers)
ALTER TABLE public.learning_videos ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Public views videos of published courses; org manages"
  ON public.learning_videos FOR SELECT TO anon, authenticated
  USING (
    public.is_published_learning_course(course_id)
    OR EXISTS (
      SELECT 1 FROM public.learning_courses lc
      WHERE lc.id = course_id AND public.can_manage_org_learning(lc.organization_id)
    )
  );
CREATE POLICY "Org learning managers edit videos"
  ON public.learning_videos FOR ALL TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.learning_courses lc
      WHERE lc.id = course_id AND public.can_manage_org_learning(lc.organization_id)
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.learning_courses lc
      WHERE lc.id = course_id AND public.can_manage_org_learning(lc.organization_id)
    )
  );

-- Enrollments
ALTER TABLE public.learning_enrollments ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Users view own enrollments; org managers view course enrollments"
  ON public.learning_enrollments FOR SELECT TO authenticated
  USING (
    user_id = auth.uid()
    OR EXISTS (
      SELECT 1 FROM public.learning_courses lc
      WHERE lc.id = course_id AND public.can_manage_org_learning(lc.organization_id)
    )
  );
CREATE POLICY "Authenticated users enroll in published free courses"
  ON public.learning_enrollments FOR INSERT TO authenticated
  WITH CHECK (
    user_id = auth.uid()
    AND public.is_published_learning_course(course_id)
  );
CREATE POLICY "Users update own enrollment timestamps"
  ON public.learning_enrollments FOR UPDATE TO authenticated
  USING (user_id = auth.uid())
  WITH CHECK (user_id = auth.uid());

-- Progress (strictly private to user)
ALTER TABLE public.learning_progress ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Users manage own learning progress"
  ON public.learning_progress FOR ALL TO authenticated
  USING (user_id = auth.uid())
  WITH CHECK (user_id = auth.uid());

-- Reviews
ALTER TABLE public.learning_reviews ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Public views reviews of published courses"
  ON public.learning_reviews FOR SELECT TO anon, authenticated
  USING (public.is_published_learning_course(course_id));
CREATE POLICY "Enrolled users write own reviews"
  ON public.learning_reviews FOR ALL TO authenticated
  USING (user_id = auth.uid())
  WITH CHECK (
    user_id = auth.uid()
    AND EXISTS (
      SELECT 1 FROM public.learning_enrollments le
      WHERE le.course_id = learning_reviews.course_id AND le.user_id = auth.uid()
    )
  );

-- ==============================================================================
-- 6. Storage Buckets for Video & Thumbnails
-- ==============================================================================
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES
  (
    'learning-thumbnails',
    'learning-thumbnails',
    TRUE,
    5242880,
    ARRAY['image/jpeg', 'image/png', 'image/webp']
  ),
  (
    'learning-videos',
    'learning-videos',
    FALSE,
    104857600,
    ARRAY['video/mp4', 'video/webm']
  )
ON CONFLICT (id) DO NOTHING;

DROP POLICY IF EXISTS "Public read learning thumbnails" ON storage.objects;
CREATE POLICY "Public read learning thumbnails"
  ON storage.objects FOR SELECT TO public
  USING (bucket_id = 'learning-thumbnails');

DROP POLICY IF EXISTS "Org learning managers manage thumbnails" ON storage.objects;
CREATE POLICY "Org learning managers manage thumbnails"
  ON storage.objects FOR ALL TO authenticated
  USING (
    bucket_id = 'learning-thumbnails'
    AND (
      public.is_admin()
      OR (
        (storage.foldername(name))[1] ~* '^[0-9a-f-]{36}$'
        AND public.can_manage_org_learning(((storage.foldername(name))[1])::uuid)
      )
    )
  )
  WITH CHECK (
    bucket_id = 'learning-thumbnails'
    AND (
      public.is_admin()
      OR (
        (storage.foldername(name))[1] ~* '^[0-9a-f-]{36}$'
        AND public.can_manage_org_learning(((storage.foldername(name))[1])::uuid)
      )
    )
  );

DROP POLICY IF EXISTS "Org learning managers upload videos" ON storage.objects;
CREATE POLICY "Org learning managers upload videos"
  ON storage.objects FOR ALL TO authenticated
  USING (
    bucket_id = 'learning-videos'
    AND (
      public.is_admin()
      OR (
        (storage.foldername(name))[1] ~* '^[0-9a-f-]{36}$'
        AND public.can_manage_org_learning(((storage.foldername(name))[1])::uuid)
      )
    )
  )
  WITH CHECK (
    bucket_id = 'learning-videos'
    AND (
      public.is_admin()
      OR (
        (storage.foldername(name))[1] ~* '^[0-9a-f-]{36}$'
        AND public.can_manage_org_learning(((storage.foldername(name))[1])::uuid)
      )
    )
  );

DROP POLICY IF EXISTS "Enrolled students read learning videos" ON storage.objects;
CREATE POLICY "Enrolled students read learning videos"
  ON storage.objects FOR SELECT TO authenticated
  USING (
    bucket_id = 'learning-videos'
    AND (
      public.is_admin()
      OR EXISTS (
        SELECT 1
        FROM public.learning_videos lv
        JOIN public.learning_enrollments le ON le.course_id = lv.course_id
        WHERE lv.storage_path = name AND le.user_id = auth.uid()
      )
    )
  );

