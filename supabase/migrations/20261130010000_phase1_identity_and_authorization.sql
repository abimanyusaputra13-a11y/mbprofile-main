-- ==============================================================================
-- Phase 1 Migration: Identity, Student Profiles, and Organization-Scoped RBAC
-- Departemen Manajemen Bisnis ITS (Kantin MB)
-- ==============================================================================
-- Scope:
--   1. public.profiles (linked 1:1 to auth.users, no duplicated auth secrets)
--   2. public.organization_members (multi-org membership & org-scoped roles)
--   3. public.organization_invitations (token-based org invitations)
--   4. Non-recursive SECURITY DEFINER RLS helpers & strict RLS policies
--   5. Trigger-enforced protection against self-verification / status tampering
--
-- Notes:
--   - The `organizations` table belongs to Phase 2; `organization_id` UUIDs
--     are indexed now and ready for Phase 2 foreign-key attachment.
--   - Global `platform_admin` continues to use `public.admin_users` / `public.is_admin()`.
-- ==============================================================================

-- 0. Self-contained updated_at trigger function
CREATE OR REPLACE FUNCTION public.phase1_set_updated_at()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$;

-- ==============================================================================
-- 1. Student / User Profiles Table
-- ==============================================================================
CREATE TABLE IF NOT EXISTS public.profiles (
  id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  full_name TEXT NOT NULL DEFAULT '',
  student_id_number TEXT,
  avatar_url TEXT,
  study_program TEXT,
  faculty_or_department TEXT,
  enrollment_year SMALLINT CHECK (enrollment_year IS NULL OR (enrollment_year BETWEEN 1990 AND 2100)),
  verification_status TEXT NOT NULL DEFAULT 'unverified'
    CHECK (verification_status IN ('unverified', 'pending', 'verified', 'rejected')),
  account_status TEXT NOT NULL DEFAULT 'active'
    CHECK (account_status IN ('active', 'suspended')),
  verified_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_profiles_student_id_unique
  ON public.profiles (student_id_number)
  WHERE student_id_number IS NOT NULL AND length(trim(student_id_number)) > 0;

CREATE INDEX IF NOT EXISTS idx_profiles_verification_status
  ON public.profiles (verification_status);

DROP TRIGGER IF EXISTS trigger_profiles_updated_at ON public.profiles;
CREATE TRIGGER trigger_profiles_updated_at
  BEFORE UPDATE ON public.profiles
  FOR EACH ROW
  EXECUTE FUNCTION public.phase1_set_updated_at();

-- Prevent non-admin users from altering verification_status, verified_at, or account_status
CREATE OR REPLACE FUNCTION public.protect_profile_privileged_columns()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF auth.uid() IS NOT NULL AND NOT public.is_admin() THEN
    IF NEW.verification_status IS DISTINCT FROM OLD.verification_status
       OR NEW.verified_at IS DISTINCT FROM OLD.verified_at
       OR NEW.account_status IS DISTINCT FROM OLD.account_status THEN
      RAISE EXCEPTION 'Insufficient privileges to modify verification or account status';
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trigger_protect_profile_privileged_columns ON public.profiles;
CREATE TRIGGER trigger_protect_profile_privileged_columns
  BEFORE UPDATE ON public.profiles
  FOR EACH ROW
  EXECUTE FUNCTION public.protect_profile_privileged_columns();

-- ==============================================================================
-- 2. Organization Members Table (Multi-Org, Org-Scoped Roles)
-- ==============================================================================
CREATE TABLE IF NOT EXISTS public.organization_members (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  role TEXT NOT NULL CHECK (
    role IN ('owner', 'administrator', 'recruitment_manager', 'learning_manager', 'member')
  ),
  membership_status TEXT NOT NULL DEFAULT 'active' CHECK (
    membership_status IN ('active', 'invited', 'suspended', 'removed')
  ),
  invited_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  joined_at TIMESTAMPTZ DEFAULT NOW(),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Prevent duplicate active memberships for the same user in the same organization
CREATE UNIQUE INDEX IF NOT EXISTS idx_org_members_unique_active
  ON public.organization_members (organization_id, user_id)
  WHERE membership_status = 'active';

CREATE INDEX IF NOT EXISTS idx_org_members_user_id
  ON public.organization_members (user_id);

CREATE INDEX IF NOT EXISTS idx_org_members_org_id
  ON public.organization_members (organization_id);

DROP TRIGGER IF EXISTS trigger_org_members_updated_at ON public.organization_members;
CREATE TRIGGER trigger_org_members_updated_at
  BEFORE UPDATE ON public.organization_members
  FOR EACH ROW
  EXECUTE FUNCTION public.phase1_set_updated_at();

-- ==============================================================================
-- 3. Organization Invitations Table
-- ==============================================================================
CREATE TABLE IF NOT EXISTS public.organization_invitations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL,
  invited_email TEXT NOT NULL,
  invited_user_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  role TEXT NOT NULL CHECK (
    role IN ('owner', 'administrator', 'recruitment_manager', 'learning_manager', 'member')
  ),
  status TEXT NOT NULL DEFAULT 'pending' CHECK (
    status IN ('pending', 'accepted', 'declined', 'revoked', 'expired')
  ),
  token_hash TEXT UNIQUE NOT NULL,
  invited_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  expires_at TIMESTAMPTZ NOT NULL,
  accepted_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_org_invitations_unique_pending
  ON public.organization_invitations (organization_id, lower(invited_email))
  WHERE status = 'pending';

CREATE INDEX IF NOT EXISTS idx_org_invitations_org_id
  ON public.organization_invitations (organization_id);

DROP TRIGGER IF EXISTS trigger_org_invitations_updated_at ON public.organization_invitations;
CREATE TRIGGER trigger_org_invitations_updated_at
  BEFORE UPDATE ON public.organization_invitations
  FOR EACH ROW
  EXECUTE FUNCTION public.phase1_set_updated_at();

-- ==============================================================================
-- 4. Non-Recursive RLS Helper Functions
-- ==============================================================================
CREATE OR REPLACE FUNCTION public.has_org_role(p_org_id UUID, p_roles TEXT[])
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.organization_members om
    WHERE om.organization_id = p_org_id
      AND om.user_id = auth.uid()
      AND om.membership_status = 'active'
      AND om.role = ANY (p_roles)
  );
$$;

CREATE OR REPLACE FUNCTION public.is_org_member(p_org_id UUID)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.organization_members om
    WHERE om.organization_id = p_org_id
      AND om.user_id = auth.uid()
      AND om.membership_status = 'active'
  );
$$;

-- ==============================================================================
-- 5. Row Level Security (RLS) Policies
-- ==============================================================================

-- 5A. profiles
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users can view own profile or admin" ON public.profiles;
CREATE POLICY "Users can view own profile or admin"
  ON public.profiles
  FOR SELECT
  TO authenticated
  USING (auth.uid() = id OR public.is_admin());

DROP POLICY IF EXISTS "Users can insert own unverified profile" ON public.profiles;
CREATE POLICY "Users can insert own unverified profile"
  ON public.profiles
  FOR INSERT
  TO authenticated
  WITH CHECK (
    auth.uid() = id
    AND verification_status = 'unverified'
    AND account_status = 'active'
  );

DROP POLICY IF EXISTS "Users can update own profile or admin" ON public.profiles;
CREATE POLICY "Users can update own profile or admin"
  ON public.profiles
  FOR UPDATE
  TO authenticated
  USING (auth.uid() = id OR public.is_admin())
  WITH CHECK (auth.uid() = id OR public.is_admin());

DROP POLICY IF EXISTS "Admins can delete profiles" ON public.profiles;
CREATE POLICY "Admins can delete profiles"
  ON public.profiles
  FOR DELETE
  TO authenticated
  USING (public.is_admin());

-- 5B. organization_members
ALTER TABLE public.organization_members ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Members, org admins, and platform admins can view memberships" ON public.organization_members;
CREATE POLICY "Members, org admins, and platform admins can view memberships"
  ON public.organization_members
  FOR SELECT
  TO authenticated
  USING (
    user_id = auth.uid()
    OR public.is_admin()
    OR public.has_org_role(organization_id, ARRAY['owner', 'administrator'])
  );

DROP POLICY IF EXISTS "Org admins and platform admins can add members" ON public.organization_members;
CREATE POLICY "Org admins and platform admins can add members"
  ON public.organization_members
  FOR INSERT
  TO authenticated
  WITH CHECK (
    public.is_admin()
    OR (
      public.has_org_role(organization_id, ARRAY['owner', 'administrator'])
      AND (
        role <> 'owner'
        OR public.has_org_role(organization_id, ARRAY['owner'])
      )
    )
  );

DROP POLICY IF EXISTS "Org admins and platform admins can update members" ON public.organization_members;
CREATE POLICY "Org admins and platform admins can update members"
  ON public.organization_members
  FOR UPDATE
  TO authenticated
  USING (
    public.is_admin()
    OR public.has_org_role(organization_id, ARRAY['owner', 'administrator'])
  )
  WITH CHECK (
    public.is_admin()
    OR (
      public.has_org_role(organization_id, ARRAY['owner', 'administrator'])
      AND (
        role <> 'owner'
        OR public.has_org_role(organization_id, ARRAY['owner'])
      )
    )
  );

DROP POLICY IF EXISTS "Org admins and platform admins can remove members" ON public.organization_members;
CREATE POLICY "Org admins and platform admins can remove members"
  ON public.organization_members
  FOR DELETE
  TO authenticated
  USING (
    public.is_admin()
    OR public.has_org_role(organization_id, ARRAY['owner', 'administrator'])
  );

-- 5C. organization_invitations
ALTER TABLE public.organization_invitations ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Org admins, invitees, and platform admins can view invitations" ON public.organization_invitations;
CREATE POLICY "Org admins, invitees, and platform admins can view invitations"
  ON public.organization_invitations
  FOR SELECT
  TO authenticated
  USING (
    public.is_admin()
    OR public.has_org_role(organization_id, ARRAY['owner', 'administrator'])
    OR lower(invited_email) = lower(COALESCE(auth.jwt() ->> 'email', ''))
  );

DROP POLICY IF EXISTS "Org admins and platform admins can create invitations" ON public.organization_invitations;
CREATE POLICY "Org admins and platform admins can create invitations"
  ON public.organization_invitations
  FOR INSERT
  TO authenticated
  WITH CHECK (
    public.is_admin()
    OR public.has_org_role(organization_id, ARRAY['owner', 'administrator'])
  );

DROP POLICY IF EXISTS "Org admins and platform admins can update invitations" ON public.organization_invitations;
CREATE POLICY "Org admins and platform admins can update invitations"
  ON public.organization_invitations
  FOR UPDATE
  TO authenticated
  USING (
    public.is_admin()
    OR public.has_org_role(organization_id, ARRAY['owner', 'administrator'])
  )
  WITH CHECK (
    public.is_admin()
    OR public.has_org_role(organization_id, ARRAY['owner', 'administrator'])
  );

DROP POLICY IF EXISTS "Org admins and platform admins can delete invitations" ON public.organization_invitations;
CREATE POLICY "Org admins and platform admins can delete invitations"
  ON public.organization_invitations
  FOR DELETE
  TO authenticated
  USING (
    public.is_admin()
    OR public.has_org_role(organization_id, ARRAY['owner', 'administrator'])
  );

