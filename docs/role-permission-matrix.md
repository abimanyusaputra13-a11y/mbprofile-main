# Role & Permission Matrix — Phase 1

**Project:** Kantin MB (`mbprofile-main`)  
**Source of Truth:** `src/lib/auth/roles.ts`, `src/lib/auth/session.ts`, `supabase/migrations/20261130010000_phase1_identity_and_authorization.sql`

---

## 1. Two-Scope Authorization Model

1. **Global Roles (`GlobalRole`):**
   - `platform_admin` — Resolved from `public.admin_users`. Holds platform-wide administration capabilities and administrative override across organizations.
   - `student` — Default authenticated user role. Holds self-service profile permissions (`profile.read_own`, `profile.update_own`) and zero platform-admin privileges.
2. **Organization-Scoped Roles (`OrganizationRole`):**
   - Stored per `(organization_id, user_id)` in `public.organization_members` (with a partial unique index on `membership_status = 'active'`).
   - A user can hold **different roles across multiple organizations** (e.g., `owner` in Organization A and `member` in Organization B).

---

## 2. Global Role Permission Matrix

| Permission | `platform_admin` | `student` |
|---|---|---|
| `profile.read_own` | Yes | Yes |
| `profile.update_own` | Yes | Yes |
| `admin:access` | Yes | No |
| `courses:manage` / `courses:publish` | Yes | No |
| `announcements:manage` | Yes | No |
| `materials:manage` / `materials:moderate` | Yes | No |
| `achievements:moderate` | Yes | No |
| `quizzes:manage` | Yes | No |
| `lecturers:manage` | Yes | No |
| Organization-scoped permissions (`organization.*`, `recruitment.*`, `learning.*`) | Yes (override) | Only via active `organization_members` row for target `organizationId` |

---

## 3. Organization-Scoped Role Permission Matrix

| Permission | `owner` | `administrator` | `recruitment_manager` | `learning_manager` | `member` |
|---|---|---|---|---|---|
| `organization.view` | Yes | Yes | Yes | Yes | Yes |
| `organization.update` | Yes | Yes | No | No | No |
| `organization.manage_members` | Yes | Yes | No | No | No |
| `organization.manage_settings` | Yes | Yes | No | No | No |
| `recruitment.create` | Yes | Yes | Yes | No | No |
| `recruitment.update` | Yes | Yes | Yes | No | No |
| `recruitment.review_applications` | Yes | Yes | Yes | No | No |
| `recruitment.manage_stages` | Yes | Yes | Yes | No | No |
| `learning.create_course` | Yes | Yes | No | Yes | No |
| `learning.update_course` | Yes | Yes | No | Yes | No |
| `learning.publish_course` | Yes | Yes | No | Yes | No |

---

## 4. Usage Examples (Server Actions)

```ts
// Global capability check
const auth = await requirePermission('announcements:manage', { actionName: 'createAnnouncement' });

// Organization-scoped capability check (validates UUID + membership in target org)
const orgAuth = await requireOrganizationPermission(
  organizationId,
  'recruitment.review_applications',
  'reviewApplicant'
);
```

---

## 5. Non-Recursive RLS Enforcement (`20261130010000_phase1_identity_and_authorization.sql`)

- `public.has_org_role(p_org_id UUID, p_roles TEXT[])` and `public.is_org_member(p_org_id UUID)` are `SECURITY DEFINER` SQL functions (`SET search_path = public`), preventing PostgreSQL recursive policy evaluation on `organization_members`.
- Users cannot insert/update `organization_members` for themselves, cannot escalate to `owner` unless already `owner` (or `platform_admin`), and cannot alter `profiles.verification_status` or `profiles.account_status` (enforced by `protect_profile_privileged_columns()` trigger).

