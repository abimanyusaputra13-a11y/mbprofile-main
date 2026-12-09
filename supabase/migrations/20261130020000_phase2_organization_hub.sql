-- ==============================================================================
-- Phase 2 Migration: Organization Hub (Directory, Profiles, Dashboard, Verification)
-- Departemen Manajemen Bisnis ITS (Kantin MB)
-- ==============================================================================
-- Dependencies:
--   - Phase 0 (public.admin_users, public.is_admin())
--   - Phase 1 (public.profiles, public.organization_members, public.organization_invitations)
-- ==============================================================================

-- 0. Updated-at trigger helper
CREATE OR REPLACE FUNCTION public.phase2_set_updated_at()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$;

-- ==============================================================================
-- 1. Core Organizations Table
-- ==============================================================================
CREATE TABLE IF NOT EXISTS public.organizations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL,
  slug TEXT NOT NULL UNIQUE,
  short_description TEXT NOT NULL DEFAULT '',
  full_description TEXT NOT NULL DEFAULT '',
  logo_url TEXT,
  cover_image_url TEXT,
  category TEXT NOT NULL CHECK (
    category IN (
      'Himpunan Mahasiswa',
      'Unit Kegiatan Mahasiswa',
      'Komunitas Akademik',
      'Komunitas Minat & Bakat',
      'Laboratorium & Riset',
      'Biro & Lembaga',
      'Lainnya'
    )
  ),
  organization_type TEXT NOT NULL CHECK (
    organization_type IN (
      'student_union',
      'club',
      'community',
      'laboratory',
      'committee',
      'other'
    )
  ),
  vision TEXT,
  mission TEXT,
  contact_email TEXT,
  instagram_url TEXT,
  website_url TEXT,
  campus TEXT NOT NULL DEFAULT 'ITS Sukolilo',
  verification_status TEXT NOT NULL DEFAULT 'pending' CHECK (
    verification_status IN ('pending', 'verified', 'rejected')
  ),
  publication_status TEXT NOT NULL DEFAULT 'draft' CHECK (
    publication_status IN ('draft', 'published', 'archived')
  ),
  rejection_reason TEXT,
  verified_at TIMESTAMPTZ,
  verified_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  created_by UUID NOT NULL REFERENCES auth.users(id) ON DELETE RESTRICT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_organizations_name_lower_unique
  ON public.organizations (lower(trim(name)));

CREATE INDEX IF NOT EXISTS idx_organizations_verification_publication
  ON public.organizations (verification_status, publication_status);

CREATE INDEX IF NOT EXISTS idx_organizations_category_type
  ON public.organizations (category, organization_type);

DROP TRIGGER IF EXISTS trigger_organizations_updated_at ON public.organizations;
CREATE TRIGGER trigger_organizations_updated_at
  BEFORE UPDATE ON public.organizations
  FOR EACH ROW
  EXECUTE FUNCTION public.phase2_set_updated_at();

-- Prevent non-admin users from tampering with verification_status, verified_at, verified_by, or publishing unverified orgs
CREATE OR REPLACE FUNCTION public.protect_organization_privileged_columns()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF auth.uid() IS NOT NULL AND NOT public.is_admin() THEN
    IF NEW.verification_status IS DISTINCT FROM OLD.verification_status
       OR NEW.verified_at IS DISTINCT FROM OLD.verified_at
       OR NEW.verified_by IS DISTINCT FROM OLD.verified_by
       OR NEW.rejection_reason IS DISTINCT FROM OLD.rejection_reason THEN
      RAISE EXCEPTION 'Insufficient privileges to modify organization verification status';
    END IF;

    IF NEW.publication_status = 'published' AND OLD.verification_status <> 'verified' THEN
      RAISE EXCEPTION 'Only verified organizations can be published';
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trigger_protect_org_privileged_columns ON public.organizations;
CREATE TRIGGER trigger_protect_org_privileged_columns
  BEFORE UPDATE ON public.organizations
  FOR EACH ROW
  EXECUTE FUNCTION public.protect_organization_privileged_columns();

-- Attach Phase 1 foreign keys to public.organizations(id) safely
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'fk_org_members_organization'
  ) THEN
    ALTER TABLE public.organization_members
      ADD CONSTRAINT fk_org_members_organization
      FOREIGN KEY (organization_id) REFERENCES public.organizations(id) ON DELETE CASCADE;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'fk_org_invitations_organization'
  ) THEN
    ALTER TABLE public.organization_invitations
      ADD CONSTRAINT fk_org_invitations_organization
      FOREIGN KEY (organization_id) REFERENCES public.organizations(id) ON DELETE CASCADE;
  END IF;
END $$;

-- ==============================================================================
-- 2. Organization Verifications (Submission & Admin Review History)
-- ==============================================================================
CREATE TABLE IF NOT EXISTS public.organization_verifications (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  submitted_by UUID NOT NULL REFERENCES auth.users(id) ON DELETE RESTRICT,
  supporting_document_path TEXT,
  supporting_notes TEXT,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (
    status IN ('pending', 'approved', 'rejected')
  ),
  rejection_reason TEXT,
  reviewed_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  reviewed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_org_verifications_org_id
  ON public.organization_verifications (organization_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_org_verifications_status
  ON public.organization_verifications (status);

-- ==============================================================================
-- 3. Organization Divisions
-- ==============================================================================
CREATE TABLE IF NOT EXISTS public.organization_divisions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  slug TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  lead_name TEXT,
  sort_order INTEGER NOT NULL DEFAULT 0,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (organization_id, slug)
);

CREATE INDEX IF NOT EXISTS idx_org_divisions_org_id
  ON public.organization_divisions (organization_id, sort_order);

DROP TRIGGER IF EXISTS trigger_org_divisions_updated_at ON public.organization_divisions;
CREATE TRIGGER trigger_org_divisions_updated_at
  BEFORE UPDATE ON public.organization_divisions
  FOR EACH ROW
  EXECUTE FUNCTION public.phase2_set_updated_at();

-- ==============================================================================
-- 4. Organization Activities & Achievements
-- ==============================================================================
CREATE TABLE IF NOT EXISTS public.organization_activities (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  activity_type TEXT NOT NULL DEFAULT 'activity' CHECK (
    activity_type IN ('activity', 'achievement', 'event', 'program')
  ),
  description TEXT NOT NULL DEFAULT '',
  activity_date DATE,
  location TEXT,
  image_url TEXT,
  is_published BOOLEAN NOT NULL DEFAULT TRUE,
  created_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_org_activities_org_id
  ON public.organization_activities (organization_id, activity_date DESC NULLS LAST);

DROP TRIGGER IF EXISTS trigger_org_activities_updated_at ON public.organization_activities;
CREATE TRIGGER trigger_org_activities_updated_at
  BEFORE UPDATE ON public.organization_activities
  FOR EACH ROW
  EXECUTE FUNCTION public.phase2_set_updated_at();

-- ==============================================================================
-- 5. Organization Audit Logs
-- ==============================================================================
CREATE TABLE IF NOT EXISTS public.organization_audit_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID REFERENCES public.organizations(id) ON DELETE CASCADE,
  actor_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  action TEXT NOT NULL,
  target_type TEXT NOT NULL,
  target_id TEXT,
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_org_audit_logs_org_id
  ON public.organization_audit_logs (organization_id, created_at DESC);

-- ==============================================================================
-- 6. Prevent Last-Owner Removal / Demotion Trigger
-- ==============================================================================
CREATE OR REPLACE FUNCTION public.prevent_last_owner_loss()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  remaining_owners INTEGER;
BEGIN
  IF (TG_OP = 'DELETE' AND OLD.role = 'owner' AND OLD.membership_status = 'active')
     OR (
       TG_OP = 'UPDATE'
       AND OLD.role = 'owner'
       AND OLD.membership_status = 'active'
       AND (NEW.role <> 'owner' OR NEW.membership_status <> 'active')
     ) THEN
    SELECT COUNT(*)
    INTO remaining_owners
    FROM public.organization_members
    WHERE organization_id = OLD.organization_id
      AND role = 'owner'
      AND membership_status = 'active'
      AND id <> OLD.id;

    IF remaining_owners = 0 THEN
      RAISE EXCEPTION 'Cannot remove or demote the last active owner of an organization';
    END IF;
  END IF;

  IF TG_OP = 'DELETE' THEN
    RETURN OLD;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trigger_prevent_last_owner_loss ON public.organization_members;
CREATE TRIGGER trigger_prevent_last_owner_loss
  BEFORE UPDATE OR DELETE ON public.organization_members
  FOR EACH ROW
  EXECUTE FUNCTION public.prevent_last_owner_loss();

-- ==============================================================================
-- 7. Helper Functions & RLS Policies
-- ==============================================================================
CREATE OR REPLACE FUNCTION public.is_organization_member(target_org_id UUID)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.organization_members
    WHERE organization_id = target_org_id
      AND user_id = auth.uid()
      AND membership_status = 'active'
  );
$$;

CREATE OR REPLACE FUNCTION public.is_organization_admin(target_org_id UUID)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT public.has_org_role(target_org_id, ARRAY['owner', 'administrator']);
$$;

CREATE OR REPLACE FUNCTION public.accept_organization_invitation(p_token_hash TEXT)
RETURNS UUID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_user_id UUID := auth.uid();
  v_user_email TEXT := lower(coalesce(auth.jwt() ->> 'email', ''));
  v_inv public.organization_invitations%ROWTYPE;
BEGIN
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Authentication required';
  END IF;

  SELECT *
  INTO v_inv
  FROM public.organization_invitations
  WHERE token_hash = p_token_hash
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Undangan tidak ditemukan.';
  END IF;

  IF v_inv.status <> 'pending' THEN
    RAISE EXCEPTION 'Undangan ini sudah tidak berlaku (status: %).', v_inv.status;
  END IF;

  IF v_inv.expires_at <= NOW() THEN
    UPDATE public.organization_invitations
    SET status = 'expired'
    WHERE id = v_inv.id;
    RAISE EXCEPTION 'Undangan telah kedaluwarsa.';
  END IF;

  IF lower(v_inv.invited_email) <> v_user_email AND v_inv.invited_user_id IS DISTINCT FROM v_user_id THEN
    RAISE EXCEPTION 'Undangan ini ditujukan untuk email lain.';
  END IF;

  INSERT INTO public.organization_members (
    organization_id,
    user_id,
    role,
    membership_status,
    invited_by,
    joined_at
  )
  VALUES (
    v_inv.organization_id,
    v_user_id,
    v_inv.role,
    'active',
    v_inv.invited_by,
    NOW()
  )
  ON CONFLICT (organization_id, user_id) WHERE membership_status = 'active'
  DO NOTHING;

  UPDATE public.organization_invitations
  SET
    status = 'accepted',
    invited_user_id = v_user_id,
    accepted_at = NOW()
  WHERE id = v_inv.id;

  INSERT INTO public.organization_audit_logs (
    organization_id,
    actor_id,
    action,
    target_type,
    target_id,
    metadata
  )
  VALUES (
    v_inv.organization_id,
    v_user_id,
    'invitation_accepted',
    'organization_invitation',
    v_inv.id::text,
    jsonb_build_object('role', v_inv.role)
  );

  RETURN v_inv.organization_id;
END;
$$;

CREATE OR REPLACE FUNCTION public.decline_organization_invitation(p_token_hash TEXT)
RETURNS UUID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_user_id UUID := auth.uid();
  v_user_email TEXT := lower(coalesce(auth.jwt() ->> 'email', ''));
  v_inv public.organization_invitations%ROWTYPE;
BEGIN
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Authentication required';
  END IF;

  SELECT *
  INTO v_inv
  FROM public.organization_invitations
  WHERE token_hash = p_token_hash
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Undangan tidak ditemukan.';
  END IF;

  IF v_inv.status <> 'pending' THEN
    RAISE EXCEPTION 'Undangan ini sudah tidak berlaku.';
  END IF;

  IF lower(v_inv.invited_email) <> v_user_email AND v_inv.invited_user_id IS DISTINCT FROM v_user_id THEN
    RAISE EXCEPTION 'Undangan ini ditujukan untuk email lain.';
  END IF;

  UPDATE public.organization_invitations
  SET
    status = 'declined',
    invited_user_id = v_user_id
  WHERE id = v_inv.id;

  INSERT INTO public.organization_audit_logs (
    organization_id,
    actor_id,
    action,
    target_type,
    target_id,
    metadata
  )
  VALUES (
    v_inv.organization_id,
    v_user_id,
    'invitation_declined',
    'organization_invitation',
    v_inv.id::text,
    jsonb_build_object('role', v_inv.role)
  );

  RETURN v_inv.organization_id;
END;
$$;

CREATE OR REPLACE FUNCTION public.is_published_organization(target_org_id UUID)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.organizations
    WHERE id = target_org_id
      AND verification_status = 'verified'
      AND publication_status = 'published'
  );
$$;

-- 7A. organizations
ALTER TABLE public.organizations ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Public can view published verified organizations" ON public.organizations;
CREATE POLICY "Public can view published verified organizations"
  ON public.organizations
  FOR SELECT
  TO anon, authenticated
  USING (
    (verification_status = 'verified' AND publication_status = 'published')
    OR public.is_admin()
    OR created_by = auth.uid()
    OR public.is_organization_member(id)
  );

DROP POLICY IF EXISTS "Authenticated users can submit pending organizations" ON public.organizations;
CREATE POLICY "Authenticated users can submit pending organizations"
  ON public.organizations
  FOR INSERT
  TO authenticated
  WITH CHECK (
    created_by = auth.uid()
    AND verification_status = 'pending'
    AND publication_status = 'draft'
  );

DROP POLICY IF EXISTS "Org admins or platform admins can update organizations" ON public.organizations;
CREATE POLICY "Org admins or platform admins can update organizations"
  ON public.organizations
  FOR UPDATE
  TO authenticated
  USING (
    public.is_admin()
    OR public.is_organization_admin(id)
    OR (created_by = auth.uid() AND verification_status = 'rejected')
  )
  WITH CHECK (
    public.is_admin()
    OR public.is_organization_admin(id)
    OR (created_by = auth.uid() AND verification_status IN ('pending', 'rejected'))
  );

DROP POLICY IF EXISTS "Platform admins can delete organizations" ON public.organizations;
CREATE POLICY "Platform admins can delete organizations"
  ON public.organizations
  FOR DELETE
  TO authenticated
  USING (public.is_admin());

-- 7B. organization_verifications
ALTER TABLE public.organization_verifications ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Submitters, org admins, and platform admins view verifications" ON public.organization_verifications;
CREATE POLICY "Submitters, org admins, and platform admins view verifications"
  ON public.organization_verifications
  FOR SELECT
  TO authenticated
  USING (
    public.is_admin()
    OR submitted_by = auth.uid()
    OR public.is_organization_admin(organization_id)
  );

DROP POLICY IF EXISTS "Authenticated users can submit verification records" ON public.organization_verifications;
CREATE POLICY "Authenticated users can submit verification records"
  ON public.organization_verifications
  FOR INSERT
  TO authenticated
  WITH CHECK (
    submitted_by = auth.uid()
    AND status = 'pending'
  );

DROP POLICY IF EXISTS "Platform admins can update verification records" ON public.organization_verifications;
CREATE POLICY "Platform admins can update verification records"
  ON public.organization_verifications
  FOR UPDATE
  TO authenticated
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

-- 7C. organization_divisions
ALTER TABLE public.organization_divisions ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Public views divisions of published orgs; members view own" ON public.organization_divisions;
CREATE POLICY "Public views divisions of published orgs; members view own"
  ON public.organization_divisions
  FOR SELECT
  TO anon, authenticated
  USING (
    (is_active = TRUE AND public.is_published_organization(organization_id))
    OR public.is_admin()
    OR public.is_organization_member(organization_id)
  );

DROP POLICY IF EXISTS "Org admins manage divisions" ON public.organization_divisions;
CREATE POLICY "Org admins manage divisions"
  ON public.organization_divisions
  FOR ALL
  TO authenticated
  USING (public.is_admin() OR public.is_organization_admin(organization_id))
  WITH CHECK (public.is_admin() OR public.is_organization_admin(organization_id));

-- 7D. organization_activities
ALTER TABLE public.organization_activities ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Public views published activities; members view own" ON public.organization_activities;
CREATE POLICY "Public views published activities; members view own"
  ON public.organization_activities
  FOR SELECT
  TO anon, authenticated
  USING (
    (is_published = TRUE AND public.is_published_organization(organization_id))
    OR public.is_admin()
    OR public.is_organization_member(organization_id)
  );

DROP POLICY IF EXISTS "Org admins manage activities" ON public.organization_activities;
CREATE POLICY "Org admins manage activities"
  ON public.organization_activities
  FOR ALL
  TO authenticated
  USING (public.is_admin() OR public.is_organization_admin(organization_id))
  WITH CHECK (public.is_admin() OR public.is_organization_admin(organization_id));

-- 7E. organization_audit_logs
ALTER TABLE public.organization_audit_logs ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Org admins and platform admins view audit logs" ON public.organization_audit_logs;
CREATE POLICY "Org admins and platform admins view audit logs"
  ON public.organization_audit_logs
  FOR SELECT
  TO authenticated
  USING (
    public.is_admin()
    OR (organization_id IS NOT NULL AND public.is_organization_admin(organization_id))
  );

DROP POLICY IF EXISTS "Authenticated actors can insert audit logs" ON public.organization_audit_logs;
CREATE POLICY "Authenticated actors can insert audit logs"
  ON public.organization_audit_logs
  FOR INSERT
  TO authenticated
  WITH CHECK (actor_id = auth.uid());

-- ==============================================================================
-- 8. Storage Buckets & Policies
-- ==============================================================================
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES
  (
    'organization-assets',
    'organization-assets',
    TRUE,
    5242880,
    ARRAY['image/jpeg', 'image/png', 'image/webp']
  ),
  (
    'organization-verifications',
    'organization-verifications',
    FALSE,
    10485760,
    ARRAY['application/pdf', 'image/jpeg', 'image/png', 'image/webp']
  )
ON CONFLICT (id) DO NOTHING;

-- Public read for organization-assets
DROP POLICY IF EXISTS "Public read organization assets" ON storage.objects;
CREATE POLICY "Public read organization assets"
  ON storage.objects
  FOR SELECT
  TO public
  USING (bucket_id = 'organization-assets');

-- Authenticated upload/update/delete for organization-assets scoped by folder = organization_id
DROP POLICY IF EXISTS "Org admins manage organization assets" ON storage.objects;
CREATE POLICY "Org admins manage organization assets"
  ON storage.objects
  FOR ALL
  TO authenticated
  USING (
    bucket_id = 'organization-assets'
    AND (
      public.is_admin()
      OR (
        (storage.foldername(name))[1] ~* '^[0-9a-f-]{36}$'
        AND public.is_organization_admin(((storage.foldername(name))[1])::uuid)
      )
    )
  )
  WITH CHECK (
    bucket_id = 'organization-assets'
    AND (
      public.is_admin()
      OR (
        (storage.foldername(name))[1] ~* '^[0-9a-f-]{36}$'
        AND public.is_organization_admin(((storage.foldername(name))[1])::uuid)
      )
    )
  );

-- Private read/upload for organization-verifications (scoped by user_id folder)
DROP POLICY IF EXISTS "Submitters and admins read verification docs" ON storage.objects;
CREATE POLICY "Submitters and admins read verification docs"
  ON storage.objects
  FOR SELECT
  TO authenticated
  USING (
    bucket_id = 'organization-verifications'
    AND (
      public.is_admin()
      OR (storage.foldername(name))[1] = auth.uid()::text
    )
  );

DROP POLICY IF EXISTS "Authenticated users upload own verification docs" ON storage.objects;
CREATE POLICY "Authenticated users upload own verification docs"
  ON storage.objects
  FOR INSERT
  TO authenticated
  WITH CHECK (
    bucket_id = 'organization-verifications'
    AND (storage.foldername(name))[1] = auth.uid()::text
  );
