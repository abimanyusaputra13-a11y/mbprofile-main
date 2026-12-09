# Organization Data Model (Phase 2)

## Overview

Phase 2 extends the Phase 1 identity model (`public.profiles`, `public.organization_members`, `public.organization_invitations`) with full campus organization entities in `supabase/migrations/20261130020000_phase2_organization_hub.sql`.

## Entities

### 1. `public.organizations`
Stores the core organization profile, classification, verification state, and publication state.
- **Identity & Classification:** `id`, `name` (unique case-insensitive index), `slug` (unique), `short_description`, `full_description`, `logo_url`, `cover_image_url`, `category`, `organization_type`, `vision`, `mission`, `contact_email`, `instagram_url`, `website_url`, `campus`.
- **Workflow & Governance:** `verification_status` (`pending` | `verified` | `rejected`), `publication_status` (`draft` | `published` | `archived`), `rejection_reason`, `verified_at`, `verified_by`, `created_by`, `created_at`, `updated_at`.
- **Database Guard:** Trigger `protect_organization_privileged_columns` prevents non-admin users from altering verification fields or publishing an unverified organization.

### 2. `public.organization_verifications`
Tracks every initial submission, resubmission, supporting document path (`organization-verifications` private bucket), verifier notes, and admin review decision (`pending` | `approved` | `rejected`).

### 3. `public.organization_divisions`
Stores organization divisions/departments (`id`, `organization_id`, `name`, `slug`, `description`, `lead_name`, `sort_order`, `is_active`, `created_at`, `updated_at`) with `UNIQUE (organization_id, slug)`.

### 4. `public.organization_activities`
Stores published and draft organization activities, achievements, events, and programs (`id`, `organization_id`, `title`, `activity_type`, `description`, `activity_date`, `location`, `image_url`, `is_published`, `created_by`, `created_at`, `updated_at`).

### 5. `public.organization_audit_logs`
Records security-relevant organization actions (`organization_submitted`, `organization_resubmitted`, `organization_approved`, `organization_rejected`, `organization_profile_updated`, `invitation_created`, `invitation_accepted`, `invitation_declined`, `invitation_revoked`, `member_role_updated`, `member_removed`, `ownership_transferred`).

### 6. Phase 1 Foreign Key Attachments
- `organization_members.organization_id` → `public.organizations(id) ON DELETE CASCADE`
- `organization_invitations.organization_id` → `public.organizations(id) ON DELETE CASCADE`
- Trigger `prevent_last_owner_loss` ensures an organization always retains at least one active `owner`.

## Storage Buckets
- **`organization-assets` (public):** Organization logos and cover images stored under `<organizationId>/...`. Write access is restricted to authenticated organization admins (`owner`, `administrator`) or `platform_admin`.
- **`organization-verifications` (private):** Supporting verification documents stored under `<userId>/...`. Read access is restricted to the uploader and `platform_admin` via signed URLs.

