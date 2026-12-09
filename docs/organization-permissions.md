# Organization Permissions & Isolation (Phase 2)

## Authorization Architecture
All organization actions enforce server-side authorization via `src/lib/auth/session.ts` (`requireAuthenticatedUser`, `requirePermission`, `requirePlatformAdmin`) and database-level RLS in `supabase/migrations/20261130020000_phase2_organization_hub.sql`.

## Role Capabilities
| Role | View Dashboard | Update Profile / Media / Divisions / Activities | Manage Members & Invitations | Assign `owner` / Transfer Ownership | Approve / Reject Org Verification |
|---|:---:|:---:|:---:|:---:|:---:|
| `platform_admin` (Global) | Yes | Yes | Yes | Yes | Yes |
| `owner` (Org-scoped) | Yes | Yes | Yes | Yes | No |
| `administrator` (Org-scoped) | Yes | Yes | Yes | No | No |
| `recruitment_manager` (Org-scoped) | Yes | No | No | No | No |
| `learning_manager` (Org-scoped) | Yes | No | No | No | No |
| `member` (Org-scoped) | Yes | No | No | No | No |

## Security Invariants Enforced
1. **No Self-Promotion:** `updateMemberRoleAction` blocks users from modifying their own role (except `platform_admin`).
2. **Owner Protection:** Only an existing `owner` or `platform_admin` can invite as `owner`, modify an `owner`, or transfer ownership.
3. **Last-Owner Guard:** Database trigger `prevent_last_owner_loss` and server action checks prevent removing or demoting the last active `owner`.
4. **Cross-Organization Isolation:** Every dashboard query, mutation, and storage folder (`organization-assets/<organizationId>/...`) is scoped by `organizationId` and verified against `organization_members`.
5. **Verification Gate:** Database trigger `protect_organization_privileged_columns` prevents non-admins from changing `verification_status` or setting `publication_status = 'published'` on unverified organizations.
6. **Private Verification Documents:** Stored in the `organization-verifications` private bucket and accessed only via short-lived signed URLs by `platform_admin` or the submitter.

