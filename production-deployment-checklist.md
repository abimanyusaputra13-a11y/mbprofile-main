# Production Deployment Checklist — Kantin MB Platform

## 1. Supabase Database Migrations (P0 — Required First)

Open **Supabase Dashboard** (`bhlnebucooffqncaaxpn.supabase.co`) → **SQL Editor** and execute the following three migration files **in exact order**:

1. `supabase/migrations/20261130020000_phase2_organization_hub.sql`
2. `supabase/migrations/20261201000000_phase3_recruitment_hub.sql`
3. `supabase/migrations/20261201010000_phase4_learning_center.sql`

### Prerequisites & Verification
- Confirm Phase 0 & Phase 1 tables already exist (`admin_users`, `profiles`, `organization_members`, `organization_invitations`) — verified present.
- After running all 3 scripts, verify in **Table Editor** or **SQL Editor**:
  - `organizations`, `organization_verifications`, `organization_divisions`, `organization_activities`, `organization_audit_logs` exist.
  - `recruitment_periods`, `recruitment_positions`, `recruitment_requirements`, `recruitment_questions`, `recruitment_stages`, `recruitment_stage_assignments`, `applications`, `application_answers`, `application_documents`, `application_stage_progress`, `application_status_history`, `application_reviews`, `notifications` exist.
  - `learning_categories` (6 seeded rows), `learning_courses`, `learning_sections`, `learning_videos`, `learning_enrollments`, `learning_progress`, `learning_reviews` exist.
  - Storage buckets `organization-assets`, `organization-verifications`, `recruitment-documents`, `learning-thumbnails`, `learning-videos` exist.
- If PostgREST still returns `PGRST205` after running migrations, run `NOTIFY pgrst, 'reload schema';` in SQL Editor or restart API via **Project Settings → API**.

---

## 2. Vercel Environment Variables (P2)

In **Vercel Dashboard → Project → Settings → Environment Variables** (Production & Preview as needed):

| Variable | Visibility | Value / Source |
|---|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | Public | `https://bhlnebucooffqncaaxpn.supabase.co` |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Public | Supabase Project Settings → API → `anon` `public` key |
| `SUPABASE_SERVICE_ROLE_KEY` | **Server-Only (Secret)** | Supabase Project Settings → API → `service_role` secret (NEVER prefix with `NEXT_PUBLIC_`) |
| `NEXT_PUBLIC_SITE_URL` | Public | Exact production URL, e.g. `https://YOUR-PRODUCTION-DOMAIN` (no trailing slash) |

> **Security Note:** `SUPABASE_SERVICE_ROLE_KEY` is required on the server for `requestVerificationAction()` in `src/lib/actions/profile.ts`, rejected-organization resubmission in `src/lib/actions/organizations.ts`, and quiz grading in `src/lib/actions/weeklyLearning.ts`.

---

## 3. Supabase Authentication Redirect URLs (P2)

In **Supabase Dashboard → Authentication → URL Configuration**:

1. Set **Site URL** to your production domain:
   - `https://YOUR-PRODUCTION-DOMAIN`
2. Under **Redirect URLs**, add:
   - `https://YOUR-PRODUCTION-DOMAIN/auth/callback`
   - `http://localhost:3000/auth/callback` (keep for local development)

---

## 4. Production Build & Deployment

1. Run local validation before pushing:
   - `npx tsc --noEmit`
   - `npm run lint`
   - `npm run build`
2. Deploy to Vercel (Git push to main branch or `vercel --prod`).

---

## 5. Post-Deployment Smoke Testing (Scenarios A–E)

1. Verify `/` loads with 0 console errors.
2. Verify `/login`, `/register`, `/admin/login` render and authenticate properly (confirm email & password reset redirect to `https://YOUR-PRODUCTION-DOMAIN/auth/callback`, never `localhost`).
3. Run **Scenario A** (Organization Registration at `/organisasi/daftar`).
4. Run **Scenario B** (Admin Verification at `/admin/organizations`).
5. Run **Scenario C** (Recruitment Publication at `/organization/[id]/recruitment`).
6. Run **Scenario D** (Applicant Flow at `/rekrutmen/[id]/daftar` & `/dashboard/aplikasi/[applicationId]`).
7. Run **Scenario E** (Free Learning Center at `/learning`, `/organization/[id]/learning`, `/admin/learning`, `/learning/[slug]/belajar`).

