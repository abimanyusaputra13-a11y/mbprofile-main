# Security Audit & Remediation Report — Phase 0

**Project:** Kantin MB (`mbprofile-main` — Departemen Manajemen Bisnis ITS)  
**Audit Date:** 2026-11-30  

---

## 1. Executive Summary

Prior to Phase 0 remediation, the application had critical authorization, data-exposure, and input-validation gaps across Server Actions, Admin routes, Next.js middleware (`proxy.ts`), and Supabase RLS policies. All critical application-layer issues have been remediated in this phase, and a database RLS hardening migration (`supabase/migrations/20261130000000_phase0_security_hardening.sql`) has been prepared for DBA review.

---

## 2. Vulnerabilities Identified & Remediated

### Issue 1: Missing Authorization Checks in Announcement Operations
- **Affected Files:** `src/lib/actions/announcements.ts`
- **Vulnerability:** Admin announcement mutations (`createAnnouncement`, `updateAnnouncement`, `deleteAnnouncement`, `toggleAnnouncementPin`, `toggleAnnouncementPublish`) and `getAdminAnnouncements` lacked enforced server-side permission checks.
- **Impact:** Any unauthenticated or non-admin caller invoking Server Action endpoints could read unpublished announcements or create/modify/delete official departmental announcements.
- **Remediation:** Enforced `requirePermission('announcements:manage')` at the top of every admin announcement query and mutation, paired with input length validation and `isSafeHttpOrRelativeUrl()` URL sanitization for `linkUrl`.

### Issue 2: Unenforced Admin Verification & Weak Route Protection
- **Affected Files:** `src/lib/supabase/auth.ts`, `src/app/admin/**/page.tsx`, `src/proxy.ts`
- **Vulnerability:** Admin verification results were not consistently enforced across all admin Server Components and actions, and Next.js 16 route protection (`src/proxy.ts`) needed centralized session refresh and admin gating.
- **Impact:** Unauthorized users could access admin pages or invoke admin-only actions.
- **Remediation:**
  - Created centralized RBAC & session layer in `src/lib/auth/roles.ts`, `src/lib/auth/session.ts`, and `src/lib/auth/index.ts`.
  - Updated `src/lib/supabase/auth.ts` (`verifyAdminStatus()`) to delegate to the centralized auth layer.
  - Added `src/proxy.ts` to refresh Supabase SSR sessions and enforce `isUserPlatformAdmin()` on `/admin/*` routes (excluding `/admin/login`), redirecting unauthorized requests.
  - Added explicit `verifyAdminStatus()` + `redirect()` guards in admin Server Components (`src/app/admin/page.tsx`, `announcements/page.tsx`, `materials/page.tsx`, `achievements/page.tsx`, `courses/new/page.tsx`, `courses/[id]/page.tsx`, `quizzes/page.tsx`, `quizzes/[quizId]/page.tsx`).

### Issue 3: Missing Permission Checks & Path Traversal / Arbitrary Signing in Materials, Courses & Achievements
- **Affected Files:** `src/lib/actions/materials.ts`, `src/lib/actions/courses.ts`, `src/lib/actions/achievements.ts`
- **Vulnerability:**
  - Material, course, and achievement admin actions lacked consistent `requirePermission()` guards and UUID validation.
  - Signed download URL helpers (`getMaterialDownloadUrl`, `getAttachmentDownloadUrl`, `getCertificateDownloadUrl`) could sign arbitrary storage paths without verifying ownership/publication status.
  - Public upload actions (`submitPublicMaterial`, `submitAchievementReport`) lacked strict MIME type, file size, and filename sanitization checks.
  - `addSimulatedVisits()` could mutate analytics in production.
- **Impact:** Unauthorized CRUD operations, exposure of pending/unpublished files or student certificates, arbitrary storage path signing, and unsafe file uploads.
- **Remediation:**
  - Added `requirePermission()` (`materials:manage`, `courses:manage`, `achievements:manage`) to all privileged actions.
  - Added `isValidUuid()` validation on all entity IDs in `src/lib/validation.ts`.
  - Restricted `getMaterialDownloadUrl()` to published materials (or admin), `getAttachmentDownloadUrl()` to published courses & attachments (or admin), and `getCertificateDownloadUrl()` to `APPROVED` achievements (or admin).
  - Enforced `validateFileUpload()` and `sanitizeStorageFilename()` on uploads.
  - Blocked `addSimulatedVisits()` in production (`NODE_ENV === 'production'`).

### Issue 4: Inappropriate Service-Role Client Usage & Hardcoded Fallback URLs
- **Affected Files:** `src/lib/supabase/server.ts`, `src/lib/lecturers.ts`, `src/lib/actions/*.ts`
- **Vulnerability:**
  - `createAdminClient()` (using `SUPABASE_SERVICE_ROLE_KEY`) bypasses all RLS; previously mixed with public/user-scoped reads or fallback URLs.
  - Hardcoded fallback Supabase URLs existed in `server.ts` and `lecturers.ts`.
- **Impact:** Over-privileged database access and environment misconfiguration masking.
- **Remediation:**
  - Removed hardcoded Supabase URL fallbacks; clients now return `null` when env vars are missing.
  - Separated clients cleanly: `createPublicClient()` (stateless anon, safe for `'use cache'`), `createClient()` (cookie-scoped SSR session), and `createAdminClient()` (strictly server-only for privileged operations like quiz grading and signed URL generation after authorization checks).

### Issue 5: Public Exposure of Quiz Answer Keys (`is_correct` & `explanation`)
- **Affected Files & Tables:** `src/lib/actions/weeklyLearning.ts`, `quiz_question_options`, `quiz_questions`, `course_quizzes`
- **Vulnerability:**
  - `supabase/migrations/20261021010000_weekly_learning_materials_and_quizzes.sql` defined `USING (true)` `SELECT` policies on `quiz_questions` and `quiz_question_options`, allowing any anonymous PostgREST client to query `is_correct` and `explanation` directly.
  - Student quiz loading could leak answer keys if not projected server-side.
- **Impact:** Complete bypass of quiz integrity — students could inspect network payloads or query Supabase directly for correct answers.
- **Remediation:**
  - `getStudentQuiz()` in `src/lib/actions/weeklyLearning.ts` strips `is_correct` and `explanation` server-side before returning `StudentQuizPayload` to `QuizTakerClient.tsx`.
  - `submitQuizAttempt()` evaluates answers 100% server-side using `createAdminClient()`.
  - `supabase/migrations/20261130000000_phase0_security_hardening.sql` (pending DBA approval) restricts `quiz_question_options` `SELECT` to `public.is_admin()`, cascades `course_quizzes` and `quiz_questions` visibility to parent published status, and provides `quiz_question_options_public` view without `is_correct`.

### Issue 6: Exposure & Forgery of `quiz_attempts` and `quiz_attempt_responses`
- **Affected Tables:** `quiz_attempts`, `quiz_attempt_responses`
- **Vulnerability:** Migration `20261021010000_weekly_learning_materials_and_quizzes.sql` created `FOR SELECT TO public USING (true)` and `FOR INSERT TO public WITH CHECK (true)` on both tables.
- **Impact:** Any anonymous user could read all students' names, identifiers (NRP), answers, and scores, or insert forged passing scores directly via Supabase REST API.
- **Remediation:** `supabase/migrations/20261130000000_phase0_security_hardening.sql` (pending DBA approval) drops the permissive public `SELECT`/`INSERT` policies and restricts `SELECT` to `public.is_admin()` or the owning authenticated user (`user_id = auth.uid()`), requiring writes to go through the server-side `submitQuizAttempt()` action.

---

## 3. Input Validation, Error Handling & Security Logging

- **`src/lib/validation.ts`:** Centralized `isValidUuid()`, `validateStringField()`, `validateNumberRange()`, `validateFileUpload()`, `sanitizeStorageFilename()`, `isSafeHttpOrRelativeUrl()`, and `normalizeSafeRedirect()`.
- **`src/lib/errors.ts`:** Centralized `logServerError()`, `logSecurityEvent()`, and `toSafeErrorMessage()`, returning safe Indonesian user-facing messages while keeping raw Postgres/Supabase error details in server logs only.
- **`src/app/admin/login/page.tsx` & `src/lib/actions/auth.ts`:** Replaced client-side redirect handling with `useActionState(signInAction, ...)` and `normalizeSafeRedirect()` to prevent open-redirect vulnerabilities.

