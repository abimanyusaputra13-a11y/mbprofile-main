# Identity & Authentication Architecture — Phase 1

**Project:** Kantin MB (`mbprofile-main` — Departemen Manajemen Bisnis ITS)  
**Date:** 2026-11-30  

---

## 1. Identity Source of Truth

- **`auth.users` (Supabase Auth):** Holds authentication credentials, email address, `email_confirmed_at`, and session/JWT lifecycle. Passwords and auth secrets are never stored in `public.profiles`.
- **`public.profiles`:** Linked 1:1 to `auth.users(id)` (`ON DELETE CASCADE`). Stores academic/student profile metadata (`full_name`, `student_id_number`, `avatar_url`, `study_program`, `faculty_or_department`, `enrollment_year`, `verification_status`, `account_status`).
- **`public.admin_users`:** Authoritative lookup for global `platform_admin` role (`isUserPlatformAdmin()`).
- **`public.organization_members` & `public.organization_invitations`:** Multi-organization membership and invitation records supporting distinct roles per organization.

---

## 2. Authentication & Registration Flow

```mermaid
flowchart TD
    A["User visits /register"] --> B["Submit form -> registerAction()"]
    B --> C["Validate name, email, password strength, optional NRP/year"]
    C --> D["supabase.auth.signUp() with emailRedirectTo=/auth/callback?next=/profile"]
    D -->|Email Confirmation Required| E["Return confirmation notice -> User clicks email link"]
    E --> F["GET /auth/callback -> exchangeCodeForSession(code)"]
    F --> G["Redirect to /profile -> getCurrentUserProfile()"]
    D -->|Session Active Immediately| G
    G --> H["Auto-initialize unverified public.profiles row if missing"]
    H --> I["Student manages profile (/profile) & security (/settings)"]
```

### Password Recovery Flow

```mermaid
flowchart LR
    A["/forgot-password"] --> B["forgotPasswordAction() -> resetPasswordForEmail()"]
    B --> C["Generic confirmation (no email enumeration)"]
    C --> D["User clicks email link -> /auth/callback?next=/settings?reset=1"]
    D --> E["exchangeCodeForSession(code)"]
    E --> F["/settings -> updatePasswordAction() -> auth.updateUser()"]
```

---

## 3. Configurable Institution Verification & SSO Provider Interface

Implemented in `src/lib/auth/provider.ts`:
- `IdentityProvider` interface (`supabasePasswordProvider`, `campusSsoProvider`) decouples UI and authorization from any single login mechanism.
- `getInstitutionVerificationConfig()` reads `INSTITUTION_ALLOWED_EMAIL_DOMAINS` and `INSTITUTION_SSO_ENABLED` from environment variables. **No campus email domain is hard-coded.**
- `evaluateInstitutionEmailHint()` returns `provesActiveStudentStatus: false` at all times: email verification confirms email ownership only, never active student enrollment. Upgrading `profiles.verification_status` to `'verified'` is restricted to `platform_admin` / future campus SSO claim verification (and blocked from client self-modification by `protect_profile_privileged_columns()` trigger).

---

## 4. Route Protection (`src/proxy.ts`)

| Route Pattern | Access Rule | Unauthenticated / Unauthorized Behavior |
|---|---|---|
| `/admin/*` (except `/admin/login`) | Authenticated + `isUserPlatformAdmin()` | Redirects to `/admin/login` |
| `/profile/*`, `/settings/*` | Authenticated user | Redirects to `/login?redirect=<path>` |
| `/login`, `/register`, `/forgot-password` | Guest only | Redirects authenticated users to `/profile` |
| `/auth/callback` | Public PKCE callback | Exchanges `code` for session and redirects safely via `normalizeSafeRedirect()` |

