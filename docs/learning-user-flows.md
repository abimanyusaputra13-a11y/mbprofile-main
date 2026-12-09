# Learning Center User Flows (Phase 4)

## 1. Course Creation & Publishing (Organization)
1. Authorized `learning_manager` / `administrator` / `owner` opens `/organization/[organizationId]/learning`.
2. Creates a draft course (title, category, difficulty, duration, descriptions, learning objectives) and uploads a thumbnail.
3. Adds sections (`learning_sections`) and registers/uploads videos (`learning_videos`) via YouTube, External HTTPS URL, or direct signed-URL upload to `learning-videos`.
4. Submits the course for moderation (`pending_review`).

## 2. Course Discovery, Enrollment & Playback (Student)
1. Student browses `/learning` with search, category, difficulty, sort, and pagination.
2. Opens `/learning/[slug]` to inspect objectives, outline, and free access badge.
3. Clicks **Daftar Kursus (Gratis)** (unauthenticated users are redirected to `/login?redirect=/learning/[slug]`).
4. `enrollInCourseAction` verifies publication status and prevents duplicate enrollments, then redirects to `/learning/[slug]/belajar`.
5. Student watches lessons, navigates Prev/Next, marks lessons complete (`learning_progress`), and tracks overall progress at `/dashboard/pembelajaran`.

