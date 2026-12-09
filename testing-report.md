# Testing Report — Kantin MB Platform

**Date:** 2026-12-06  
**Environment:** Local Next.js 16.4.6 (`http://localhost:3000`) connected to Supabase (`bhlnebucooffqncaaxpn.supabase.co`)

---

## 1. Automated Static, Build & Unit Test Verification

| Check | Command | Status | Result |
|---|---|---|---|
| TypeScript | `npx tsc --noEmit` | **PASS** | Exit code 0 (0 errors) |
| ESLint | `npm run lint` | **PASS** | Exit code 0 (0 errors/warnings) |
| Production Build | `$env:NODE_OPTIONS="--max-old-space-size=512"; npm run build` | **PASS** | Exit code 0; 46 routes compiled and generated (note: default Node heap without `--max-old-space-size=512` hit `Zone Allocation failed` in Windows sandbox during 3-worker static generation) |
| Phase 1 Identity & RBAC Unit Tests | `node --experimental-strip-types --test tests/phase1-identity-rbac.test.ts` | **PASS** | 6/6 tests passed |

---

## 2. Live Database Schema Verification (Supabase REST API)

| Table | HTTP Status | Result |
|---|---|---|
| `public.admin_users` | 400 (`42703` missing `id` col) | Exists (Phase 0 applied) |
| `public.profiles` | 200 `[]` | Exists (Phase 1 applied) |
| `public.organization_members` | 200 `[]` | Exists (Phase 1 applied) |
| `public.organizations` | 404 (`PGRST205`) | **MISSING** — Phase 2 migration not yet applied |
| `public.recruitment_periods` | 404 (`PGRST205`) | **MISSING** — Phase 3 migration not yet applied |
| `public.learning_courses` | 404 (`PGRST205`) | **MISSING** — Phase 4 migration not yet applied |

---

## 3. Live HTTP Endpoint & Route Protection Verification

Executed against running `next dev --port 3000` (unauthenticated):

| Route | Expected | Actual | Status |
|---|---|---|---|
| `/` | 200 OK | `200` | **PASS** |
| `/organisasi` | 200 OK | `200` | **PASS** |
| `/rekrutmen` | 200 OK | `200` | **PASS** |
| `/learning` | 200 OK | `200` | **PASS** |
| `/login` | 200 OK | `200` | **PASS** |
| `/register` | 200 OK | `200` | **PASS** |
| `/admin/login` | 200 OK | `200` | **PASS** |
| `/profile` | 307 Redirect to `/login?redirect=%2Fprofile` | `307` -> `/login?redirect=%2Fprofile` | **PASS** |
| `/organisasi/daftar` | 307 Redirect to `/login?redirect=%2Forganisasi%2Fdaftar` | `307` -> `/login?redirect=%2Forganisasi%2Fdaftar` | **PASS** |
| `/dashboard/aplikasi` | 307 Redirect to `/login?redirect=%2Fdashboard%2Faplikasi` | `307` -> `/login?redirect=%2Fdashboard%2Faplikasi` | **PASS** |
| `/dashboard/pembelajaran` | 307 Redirect to `/login?redirect=%2Fdashboard%2Fpembelajaran` | `307` -> `/login?redirect=%2Fdashboard%2Fpembelajaran` | **PASS** |
| `/admin/organizations` | 307 Redirect to `/admin/login?redirect=%2Fadmin%2Forganizations` | `307` -> `/admin/login?redirect=%2Fadmin%2Forganizations` | **PASS** |
| `/admin/learning` | 307 Redirect to `/admin/login?redirect=%2Fadmin%2Flearning` | `307` -> `/admin/login?redirect=%2Fadmin%2Flearning` | **PASS** |

---

## 4. End-to-End Scenarios A–E

### Scenario A — Organization Registration
- **Status:** **BLOCKED**
- **Test Steps:** Navigate to `/organisasi/daftar` as authenticated student, submit organization registration form, verify DB persistence in `public.organizations` and `public.organization_verifications`.
- **Expected Result:** Organization created with `verification_status = 'pending'`, `publication_status = 'draft'`.
- **Actual Result:** Cannot execute E2E flow because:
  1. `public.organizations` does not exist in `bhlnebucooffqncaaxpn.supabase.co` (`PGRST205`).
  2. Browser automation could not connect to Chrome (`DevToolsActivePort` ENOENT).
- **Root Cause:** Phase 2 migration (`20261130020000_phase2_organization_hub.sql`) has not been applied to Supabase; Chrome remote debugging is not active.
- **Fix / Next Step:** Apply Phase 2–4 migrations in Supabase SQL Editor, then run interactive browser QA.
- **Retest Result:** Not yet retested.

### Scenario B — Administrative Verification
- **Status:** **BLOCKED**
- **Test Steps:** Sign in at `/admin/login`, navigate to `/admin/organizations`, inspect pending organization, approve/reject, verify status persistence and non-admin isolation.
- **Expected Result:** Admin updates `verification_status` to `verified` or `rejected`; non-admins cannot access `/admin/organizations` or mutate privileged columns.
- **Actual Result:** Route protection verified (`307` redirect when unauthenticated); interactive approval blocked by missing `organizations` and `organization_verifications` tables (`PGRST205`) and unavailable Chrome DevTools connection.
- **Root Cause:** Phase 2 migration not applied; Chrome remote debugging inactive.
- **Retest Result:** Not yet retested.

### Scenario C — Recruitment Publication
- **Status:** **BLOCKED**
- **Test Steps:** Access `/organization/[id]/recruitment` as verified organization owner, create recruitment period, publish, verify appearance on `/rekrutmen`, verify unverified orgs cannot publish.
- **Expected Result:** Verified orgs publish periods; `enforce_verified_org_for_recruitment()` blocks unverified orgs.
- **Actual Result:** Blocked by missing `recruitment_periods` table (`PGRST205`) and unavailable Chrome DevTools connection.
- **Root Cause:** Phase 3 migration (`20261201000000_phase3_recruitment_hub.sql`) not applied; Chrome remote debugging inactive.
- **Retest Result:** Not yet retested.

### Scenario D — Recruitment Application & Tracking
- **Status:** **BLOCKED**
- **Test Steps:** Discover period at `/rekrutmen`, apply at `/rekrutmen/[id]/daftar`, track at `/dashboard/aplikasi/[applicationId]`, review as org admin, verify duplicate prevention and applicant isolation.
- **Expected Result:** `submit_recruitment_application()` persists application, status history, and notification; `application_reviews` remains hidden from applicants.
- **Actual Result:** Route protection verified (`307` redirect on `/dashboard/aplikasi`); interactive flow blocked by missing Phase 3 tables (`PGRST205`) and unavailable Chrome DevTools connection.
- **Root Cause:** Phase 3 migration not applied; Chrome remote debugging inactive.
- **Retest Result:** Not yet retested.

### Scenario E — Free Learning Center
- **Status:** **BLOCKED**
- **Test Steps:** Browse `/learning`, create course at `/organization/[id]/learning`, approve at `/admin/learning`, enroll at `/learning/[slug]`, watch lessons at `/learning/[slug]/belajar`, verify progress at `/dashboard/pembelajaran`.
- **Expected Result:** Completely free enrollment (`access_type = 'free'`), progress persisted in `learning_progress`, no payment gates.
- **Actual Result:** `/learning` returns `200 OK` and `/dashboard/pembelajaran` & `/admin/learning` enforce auth (`307`); interactive flow blocked by missing `learning_courses` table (`PGRST205`) and unavailable Chrome DevTools connection.
- **Root Cause:** Phase 4 migration (`20261201010000_phase4_learning_center.sql`) not applied; Chrome remote debugging inactive.
- **Retest Result:** Not yet retested.

