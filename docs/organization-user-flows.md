# Organization User Flows (Phase 2)

## 1. Organization Registration & Verification Flow
1. An authenticated student visits `/organisasi/daftar`.
2. The student fills out organization details (name, category, type, short/full description, vision, mission, contact & social links) and optionally uploads a private supporting document (max 10 MB).
3. `submitOrganizationAction` validates inputs, checks for duplicate name/slug, creates a `pending` / `draft` organization, stores the verification record, and logs `organization_submitted`.
4. A Platform Admin visits `/admin/organizations`, reviews details and supporting document (via time-limited signed URL), and clicks **Setujui** or **Tolak** (with a required rejection reason).
5. On approval (`approveOrganizationAction`), the organization becomes `verified` + `published`, the submitter is granted the `owner` role in `organization_members`, and `/organization/[organizationId]/dashboard` becomes accessible.
6. On rejection (`rejectOrganizationAction`), the submitter sees the rejection reason on `/organisasi/daftar` and can revise and resubmit (`resubmitOrganizationAction`).

## 2. Public Discovery & Profile Flow
1. Visitors browse `/organisasi` (`src/app/organisasi/page.tsx` + `DirectoryClient.tsx`) with live search, category filter, organization type filter, verification status filter, sorting, and pagination.
2. Only organizations with `verification_status = 'verified'` and `publication_status = 'published'` are returned by `getPublicOrganizations`.
3. Clicking a card navigates to `/organisasi/[slug]`, displaying the editorial header, cover/logo, about, vision/mission, active divisions, published activities/achievements, social links, and planned sections for Recruitment (Phase 3) and Learning (Phase 4).

## 3. Organization Management & Membership Flow
1. Authorized members access `/organization/[organizationId]/dashboard`.
2. `owner` and `administrator` roles can update organization profile details, upload logo/cover images (max 5 MB, PNG/JPG/WEBP), manage divisions and activities, and manage members/invitations.
3. Invitations created in the **Anggota & Peran** tab appear on the invitee's `/profile` page where they can accept (`accept_organization_invitation` RPC) or decline (`decline_organization_invitation` RPC).
4. Owners can transfer ownership to another active member (`transferOrganizationOwnershipAction`), promoting the target to `owner` and demoting themselves to `administrator`.

