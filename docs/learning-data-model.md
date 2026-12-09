# Learning Center Data Model (Phase 4)

## Overview
Phase 4 (`supabase/migrations/20261201010000_phase4_learning_center.sql`) provides a 100% free, organization-powered video learning platform. No payment, subscription, or transaction tables exist.

## Entity Relationship Diagram
```mermaid
erDiagram
  organizations ||--o{ learning_courses : "publishes"
  learning_categories ||--o{ learning_courses : "categorizes"
  learning_courses ||--o{ learning_sections : "contains"
  learning_sections ||--o{ learning_videos : "groups"
  learning_courses ||--o{ learning_enrollments : "enrolls"
  learning_enrollments ||--o{ learning_progress : "tracks"
  learning_videos ||--o{ learning_progress : "completes"
  learning_courses ||--o{ learning_reviews : "receives"
```

## Entities
1. `public.learning_categories` — Seeded with 6 campus business/management categories.
2. `public.learning_courses` — Core course metadata, `access_type` constrained to `'free'`, `publication_status` (`draft` | `pending_review` | `published` | `rejected` | `archived`), `enrollment_count` (updated by trigger), and verified-organization enforcement.
3. `public.learning_sections` — Ordered chapters within a course.
4. `public.learning_videos` — Video lessons referencing `video_provider` (`youtube` | `supabase_storage` | `external_url`), `video_source`, optional `storage_path`, and duration.
5. `public.learning_enrollments` — Unique `(course_id, user_id)` enrollment records.
6. `public.learning_progress` — Per-lesson completion and checkpoint position, strictly private to `auth.uid()`.
7. `public.learning_reviews` — Course ratings (1–5) and comments restricted to enrolled students.

