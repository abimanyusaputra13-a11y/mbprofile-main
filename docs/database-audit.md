# Database Audit & Reconciliation — Phase 0

**Project:** Kantin MB (`mbprofile-main` — Departemen Manajemen Bisnis ITS)  
**Audit Date:** 2026-11-30  
**Remote Schema Verification:** **Unavailable** — Supabase CLI is not installed in the workspace environment and no direct production PostgreSQL connection was available. Therefore, production schema state, live RLS policies, triggers, and `public.is_admin()` definitions **cannot be verified** from this environment and are documented strictly from repository migrations and application code.

---

## 1. Migration Inventory

| Migration File | Status | Scope |
|---|---|---|
| `supabase/migrations/20261021000000_create_lecturers_table.sql` | Existing (Applied assumed) | Creates `public.lecturers`, indexes, `updated_at` trigger, RLS policies, and `lecturer-photos` storage bucket + policies. |
| `supabase/migrations/20261021010000_weekly_learning_materials_and_quizzes.sql` | Existing (Applied assumed) | Alters `course_weekly_topics` and `course_attachments`; creates `weekly_materials`, `course_quizzes`, `quiz_questions`, `quiz_question_options`, `quiz_attempts`, `quiz_attempt_responses` with indexes and initial RLS policies. |
| `supabase/migrations/20261130000000_phase0_security_hardening.sql` | **New — PENDING DBA REVIEW** | Tightens RLS on `course_quizzes`, `quiz_questions`, `quiz_question_options`, `quiz_attempts`, `quiz_attempt_responses`, and adds `quiz_question_options_public` view. **Not applied to production.** |

---

## 2. Table & Storage Inventory

### A. Confirmed by Repository Migrations

| Table / Bucket | Purpose | Primary Key | Foreign Keys | Important Columns | RLS Status (per Migrations) | Referenced App Files | Dependencies |
|---|---|---|---|---|---|---|---|
| `public.lecturers` | Departmental lecturer directory | `id` (UUID) | None | `name`, `normalized_name`, `nip`, `position`, `photo_source_url`, `photo_storage_path`, `research_interests`, `google_scholar_url`, `scopus_url` | Enabled; public `SELECT`, admin `ALL` (`public.is_admin()`) | `src/lib/actions/lecturers.ts`, `src/lib/lecturers.ts` | `public.is_admin()`, `public.set_current_timestamp_updated_at()` |
| `public.weekly_materials` | Weekly markdown/rich learning notes | `id` (UUID) | `course_id -> courses(id)`, `weekly_topic_id -> course_weekly_topics(id)`, `created_by -> auth.users(id)` | `title`, `content`, `content_format`, `sort_order`, `status`, `is_published` | Enabled; public `SELECT` on `is_published = true` or admin; admin `ALL` | `src/lib/actions/weeklyLearning.ts` | `courses`, `course_weekly_topics`, `auth.users` |
| `public.course_quizzes` | Weekly quizzes per topic | `id` (UUID) | `course_id -> courses(id)`, `weekly_topic_id -> course_weekly_topics(id)`, `created_by -> auth.users(id)` | `title`, `status`, `is_published`, `time_limit_minutes`, `passing_score`, `max_attempts`, `shuffle_questions`, `shuffle_options`, `show_correct_answers_after_submission` | Enabled; hardened in pending migration to cascade publish check through `course_weekly_topics` & `courses` | `src/lib/actions/weeklyLearning.ts` | `courses`, `course_weekly_topics`, `auth.users` |
| `public.quiz_questions` | Questions belonging to a quiz | `id` (UUID) | `quiz_id -> course_quizzes(id)` | `question_text`, `question_type`, `points`, `display_order`, `explanation` | Enabled; originally `USING (true)` (vulnerable); pending migration restricts to published parent quiz/topic/course or admin | `src/lib/actions/weeklyLearning.ts` | `course_quizzes` |
| `public.quiz_question_options` | Answer options & correctness flag | `id` (UUID) | `question_id -> quiz_questions(id)` | `option_text`, `is_correct` (sensitive), `display_order` | Enabled; originally `USING (true)` (exposed `is_correct`); pending migration restricts `SELECT` to `public.is_admin()` + adds `quiz_question_options_public` view | `src/lib/actions/weeklyLearning.ts` | `quiz_questions` |
| `public.quiz_attempts` | Student quiz attempt records & scores | `id` (UUID) | `quiz_id -> course_quizzes(id)`, `user_id -> auth.users(id)` | `student_name`, `student_identifier`, `attempt_number`, `status`, `score`, `max_score`, `percentage`, `is_passed` | Enabled; originally `USING (true)` & `WITH CHECK (true)` (exposed PII & allowed forged scores); pending migration locks `SELECT` to owner/admin and removes public `INSERT` | `src/lib/actions/weeklyLearning.ts` | `course_quizzes`, `auth.users` |
| `public.quiz_attempt_responses` | Per-question responses for an attempt | `id` (UUID) | `attempt_id -> quiz_attempts(id)`, `question_id -> quiz_questions(id)` | `selected_option_ids`, `is_correct`, `awarded_points` | Enabled; originally `USING (true)` & `WITH CHECK (true)`; pending migration locks `SELECT` to attempt owner/admin and removes public `INSERT` | `src/lib/actions/weeklyLearning.ts` | `quiz_attempts`, `quiz_questions` |
| `storage.buckets` (`lecturer-photos`) | Public bucket for lecturer portraits | `id` (`'lecturer-photos'`) | — | `public = true`, `file_size_limit = 5242880`, image MIME types | Public `SELECT`; admin `ALL` on `storage.objects` | `src/lib/lecturers.ts` | `public.is_admin()` |

---

### B. Referenced in Application Code — Missing from Supplied Migrations

These tables and functions are actively queried by the application, so they exist (or are expected to exist) in the production Supabase database, but their `CREATE TABLE` DDL and RLS policies are **absent** from `supabase/migrations/`:

| Table / Object | Purpose | Inferred PK / Key Columns (from Code) | Referenced App Files | Risk / Notes |
|---|---|---|---|---|
| `public.admin_users` | Admin authorization lookup (`user_id` or `email` + `is_active`) | `user_id` / `email` | `src/lib/auth/session.ts` | Critical auth table; RLS & schema unverified in repo. |
| `public.announcements` | Campus/department announcements | `id` (UUID), `title`, `category`, `summary`, `content`, `event_date`, `display_date`, `is_pinned`, `link_text`, `link_url`, `is_published` | `src/lib/actions/announcements.ts` | RLS policies unverified in repo. |
| `public.courses` | Academic courses / syllabus root | `id` (UUID), `code`, `title`, `semester`, `academic_year`, `is_published`, `updated_at` | `src/lib/actions/courses.ts`, `src/lib/actions/materials.ts`, `src/lib/actions/weeklyLearning.ts`, `src/app/courses/[id]/page.tsx` | Parent of topics, assessments, summaries, references, attachments, quizzes. |
| `public.course_assessments` | Course grading breakdown items | `id` (UUID), `course_id` | `src/lib/actions/courses.ts`, `src/app/courses/[id]/page.tsx` | Dependent on `courses`. |
| `public.course_summaries` | Course summary notes | `id` (UUID), `course_id` | `src/lib/actions/courses.ts` | Dependent on `courses`. |
| `public.course_references` | Course bibliography / references | `id` (UUID), `course_id` | `src/lib/actions/courses.ts`, `src/app/courses/[id]/page.tsx` | Dependent on `courses`. |
| `public.course_weekly_topics` | Weekly syllabus topics (altered in migration 2) | `id` (UUID), `course_id`, `week_number`, `title`, `description`, `learning_objectives`, `is_published` | `src/lib/actions/courses.ts`, `src/lib/actions/weeklyLearning.ts`, `src/app/courses/[id]/page.tsx` | Base `CREATE TABLE` is missing; only `ALTER TABLE` is in migration 2. |
| `public.course_attachments` | Downloadable files per course/topic/material (altered in migration 2) | `id` (UUID), `course_id`, `weekly_topic_id`, `material_id`, `file_path` / storage key, `is_published` | `src/lib/actions/courses.ts`, `src/lib/actions/weeklyLearning.ts` | Base `CREATE TABLE` is missing; only `ALTER TABLE` is in migration 2. |
| `public.learning_materials` | Shared academic materials & student submissions | `id` (UUID), `course_id`, `title`, `status`, `file_url` / storage path | `src/lib/actions/materials.ts` | RLS policies unverified in repo. |
| `public.material_views` | Material view/visit analytics tracking | `id`, `material_id` | `src/lib/actions/materials.ts` | Used by `addSimulatedVisits()` (now blocked in production). |
| `public.student_achievements` | Wall of Fame student achievement records | `id` (UUID), `title`, `category`, `level`, `year`, `verification_status`, `certificate_storage_key` | `src/lib/actions/achievements.ts` | RLS policies unverified in repo. |
| `storage.buckets` (`course-attachments`) | Private/signed storage for course attachments, materials, certificates | `id` (`'course-attachments'`) | `src/lib/actions/achievements.ts`, `src/lib/actions/courses.ts`, `src/lib/actions/materials.ts`, `src/lib/actions/weeklyLearning.ts` | Bucket DDL & `storage.objects` policies missing from repo migrations. |
| `public.is_admin()` & `public.set_current_timestamp_updated_at()` | Helper SQL functions referenced by migrations | — | Referenced in all 3 SQL migrations | Function definitions missing from repo migrations. |

---

### C. Documented in `docs/backend-integration.md` (Legacy Phase 2 Plan) vs Actual Codebase

`docs/backend-integration.md` was written as an earlier architectural handover (referencing S3/R2, Prisma/Drizzle, OIDC, and `/api/v1/*` REST routes). The actual codebase uses **Supabase** (PostgreSQL + Supabase Auth + Supabase Storage + Next.js Server Actions) rather than REST endpoints or Prisma/Drizzle:

- `academic_resources` (doc) -> implemented in code as `learning_materials` + `course_attachments`.
- `official_documents` (doc) -> **not implemented** in any migration or Server Action query (only static/UI types or mock data).
- `lecturer_specializations` (doc) -> **not implemented** as a separate table; `lecturers.research_interests TEXT[]` is used instead.

---

## 3. Recommended Migration Reconciliation Strategy

1. **Snapshot Production Schema (Read-Only):**  
   In an authorized environment with Supabase CLI (`supabase db pull` or `pg_dump --schema-only --schema=public,storage`), export the live production DDL for all missing tables (`admin_users`, `announcements`, `courses`, `course_assessments`, `course_summaries`, `course_references`, `course_weekly_topics`, `course_attachments`, `learning_materials`, `material_views`, `student_achievements`), helper functions (`is_admin()`, `set_current_timestamp_updated_at()`), and `course-attachments` storage policies.
2. **Create Baseline Reconciliation Migration:**  
   Commit the exported baseline DDL (using `CREATE TABLE IF NOT EXISTS` / `CREATE OR REPLACE` as appropriate) into `supabase/migrations/` with a timestamp prior to `20261130000000_phase0_security_hardening.sql` so a fresh local Supabase instance can bootstrap cleanly from zero.
3. **Review & Apply Phase 0 Security Hardening:**  
   Review `supabase/migrations/20261130000000_phase0_security_hardening.sql` alongside live RLS policies on the undocumented tables, verify `SUPABASE_SERVICE_ROLE_KEY` is configured in production server env, and apply the migration.
4. **Generate Database Types:**  
   Once schema reconciliation is complete, run `supabase gen types typescript` and check in `src/types/database.ts` to eliminate manual row-type assumptions.

