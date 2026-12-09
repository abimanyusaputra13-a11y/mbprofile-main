# Environment Setup Guide — Kantin MB

## Required Environment Variables

Create `.env.local` in the project root (copy from `.env.example`, never commit `.env.local` to Git):

| Variable | Scope | Required | Description |
|---|---|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | Public (Client & Server) | Yes | Your Supabase project URL (`https://<project-ref>.supabase.co`). |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Public (Client & Server) | Yes | Supabase anon / publishable key (`NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` may also be set). |
| `SUPABASE_SERVICE_ROLE_KEY` | **Server-Only (Secret)** | Optional | Privileged Supabase service role key. Never prefix with `NEXT_PUBLIC_` or expose to client bundles. |
| `NEXT_PUBLIC_SITE_URL` | Public | Optional | Canonical origin URL (e.g. `https://kantin-mb.vercel.app`) for auth email callbacks. |

## Database & Storage Setup (Ordered Migrations)

Execute the SQL files in **Supabase Dashboard → SQL Editor** in this exact order:
1. `supabase-schema.sql` (baseline academic tables & `admin_users`)
2. `supabase/migrations/20261021000000_create_lecturers_table.sql`
3. `supabase/migrations/20261021010000_weekly_learning_materials_and_quizzes.sql`
4. `supabase/migrations/20261130000000_phase0_security_hardening.sql` (`is_admin()`, academic RLS)
5. `supabase/migrations/20261130010000_phase1_identity_and_authorization.sql` (`profiles`, `organization_members`, `organization_invitations`)
6. `supabase/migrations/20261130020000_phase2_organization_hub.sql` (`organizations`, divisions, activities, verifications, audit logs, `organization-assets` & `organization-verifications` buckets)
7. `supabase/migrations/20261201000000_phase3_recruitment_hub.sql` (`recruitment_periods`, `applications`, `application_status_history`, `application_reviews`, `notifications`, `recruitment-documents` bucket)
8. `supabase/migrations/20261201010000_phase4_learning_center.sql` (`learning_categories`, `learning_courses`, `learning_sections`, `learning_videos`, `learning_enrollments`, `learning_progress`, `learning_reviews`, `learning-thumbnails` & `learning-videos` buckets)

## Supabase Auth Configuration
1. **Authentication → URL Configuration:** Add `http://localhost:3000/auth/callback` (local) and `https://<your-domain>/auth/callback` (production) to **Redirect URLs**.
2. **Platform Admin Bootstrap:** Insert your admin user UUID into `public.admin_users (user_id)`.

