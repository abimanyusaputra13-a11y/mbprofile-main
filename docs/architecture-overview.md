# Architecture Overview — Kantin MB (`mbprofile-main`)

**Framework:** Next.js `16.4.6` (App Router, Turbopack, Cache Components)  
**Backend / BaaS:** Supabase (Auth, PostgreSQL with RLS, Storage)  
**Last Updated:** 2026-12-06 (Phase 5 Integration & QA)

---

## 1. Next.js 16 App Router & Caching Model

- **`src/proxy.ts` (Middleware Replacement):** Next.js 16 renames `middleware.ts` to `proxy.ts`. `proxy()` refreshes the Supabase SSR cookie session on matched routes and enforces `isUserPlatformAdmin()` on `/admin/*` (except `/admin/login`).
- **Cache Components (`'use cache'` & `cacheLife`):** Public static/ISR routes such as `/wall-of-fame` and `/dosen` use `'use cache'` with `cacheLife('hours')`. Because Next.js 16 forbids calling `connection()` inside `'use cache'` scopes, cached data loaders **must** use `createPublicClient()` (stateless anon client) rather than `createClient()` (which calls `await connection()` and `cookies()`).
- **Dynamic Admin Pages:** Admin routes verify session & admin role server-side via `verifyAdminStatus()` and redirect unauthorized users to `/admin/login`.

---

## 2. Supabase Client Architecture (`src/lib/supabase/server.ts`)

| Factory | Auth / Session | `connection()` | Intended Usage |
|---|---|---|---|
| `createPublicClient()` | Stateless anon key (`persistSession: false`) | No | Public read-only queries and `'use cache'` / `cacheLife()` pages |
| `createClient()` | Request-scoped SSR cookies | Yes | Authenticated Server Components and user-scoped Server Actions |
| `createAdminClient()` | Service Role Key (`SUPABASE_SERVICE_ROLE_KEY`) | No | Strictly server-only privileged writes, signed URLs after authz checks, and server-side quiz grading |

---

## 3. Centralized Authorization Foundation (`src/lib/auth/`)

Prepared to support both current global admin operations and future Phase 1+ organization-scoped RBAC without introducing premature organization tables:

- **`src/lib/auth/roles.ts`:**
  - `GlobalRole`: `'platform_admin' | 'student'`
  - `OrganizationRole`: `'owner' | 'administrator' | 'recruitment_manager' | 'learning_manager' | 'member'`
  - `Permission`: granular capabilities (`announcements:manage`, `materials:manage`, `achievements:manage`, `courses:manage`, `quizzes:manage`, `lecturers:manage`, plus future org/recruitment permissions).
  - `hasPermission()` evaluates role-to-permission grants uniformly.
- **`src/lib/auth/session.ts`:**
  - `getAuthContext()`: resolves authenticated Supabase user, checks `admin_users` table, and builds `AuthContext`.
  - `isUserPlatformAdmin()`: lightweight check used by `src/proxy.ts`.
  - `requirePlatformAdmin()` / `requirePermission(permission, opts)`: standard guards for Server Actions that log security denials via `logSecurityEvent()` and return standardized error objects.

---

## 4. Academic & Portal Modules

- **Public Portal:** `/` (`HomePageClient`), `/about`, `/dosen` (cached), `/wall-of-fame` (cached + achievement submission), `/materi-soal` (course/material explorer + public upload), `/courses`, `/courses/[id]`.
- **Weekly Learning & Quizzes:** `/courses/[id]/weeks/[topicId]` and `/courses/[id]/weeks/[topicId]/quiz/[quizId]` (`QuizTakerClient.tsx`). Quiz questions/options are projected server-side without `is_correct`; grading happens exclusively in `submitQuizAttempt()`.
- **Admin CMS (`/admin/*`):** Protected by `src/proxy.ts` + page-level `verifyAdminStatus()` + action-level `requirePermission()` across announcements, materials, achievements, courses, quizzes, organization verifications (`/admin/organizations`), and learning moderation (`/admin/learning`).

---

## 5. Campus Ecosystem Modules (Phases 1–4)

- **Identity & Authorization (Phase 1):** `/login`, `/register`, `/forgot-password`, `/auth/callback`, `/profile`, `/settings` backed by `profiles`, `organization_members`, `organization_invitations`.
- **Organization Hub (Phase 2):** `/organisasi`, `/organisasi/daftar`, `/organisasi/[slug]`, `/organization/[organizationId]/dashboard` backed by `organizations`, `organization_verifications`, `organization_divisions`, `organization_activities`, `organization_audit_logs`.
- **Recruitment Hub (Phase 3):** `/rekrutmen`, `/rekrutmen/[id]`, `/rekrutmen/[id]/daftar`, `/dashboard/aplikasi`, `/dashboard/aplikasi/[applicationId]`, `/organization/[organizationId]/recruitment` backed by `recruitment_periods`, `applications`, `application_status_history`, `application_reviews`, `notifications`, and private `recruitment-documents` bucket.
- **Learning Center (Phase 4):** `/learning`, `/learning/[slug]`, `/learning/[slug]/belajar`, `/dashboard/pembelajaran`, `/organization/[organizationId]/learning` backed by `learning_categories`, `learning_courses` (strictly free), `learning_sections`, `learning_videos`, `learning_enrollments`, `learning_progress`, `learning_reviews`, and `learning-thumbnails` / `learning-videos` buckets.

