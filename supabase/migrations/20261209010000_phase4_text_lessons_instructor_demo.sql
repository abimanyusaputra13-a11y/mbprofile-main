-- ==============================================================================
-- Phase 4 Addendum: Text-Based Lessons, Instructor Metadata, & Demo Flag
-- ==============================================================================

-- 1. Instructor metadata & demo transparency flag on learning_courses
ALTER TABLE public.learning_courses
  ADD COLUMN IF NOT EXISTS instructor_name TEXT NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS instructor_title TEXT NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS instructor_bio TEXT NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS is_demo BOOLEAN NOT NULL DEFAULT FALSE;

CREATE INDEX IF NOT EXISTS idx_learning_courses_is_demo
  ON public.learning_courses (is_demo);

-- 2. Text-based lesson support on learning_videos
ALTER TABLE public.learning_videos
  ADD COLUMN IF NOT EXISTS lesson_type TEXT NOT NULL DEFAULT 'video',
  ADD COLUMN IF NOT EXISTS content_markdown TEXT NOT NULL DEFAULT '';

ALTER TABLE public.learning_videos
  ALTER COLUMN video_source SET DEFAULT '';

ALTER TABLE public.learning_videos
  DROP CONSTRAINT IF EXISTS learning_videos_lesson_type_check;
ALTER TABLE public.learning_videos
  ADD CONSTRAINT learning_videos_lesson_type_check
  CHECK (lesson_type IN ('video', 'text'));

ALTER TABLE public.learning_videos
  DROP CONSTRAINT IF EXISTS learning_videos_video_provider_check;
ALTER TABLE public.learning_videos
  ADD CONSTRAINT learning_videos_video_provider_check
  CHECK (video_provider IN ('youtube', 'supabase_storage', 'external_url', 'text'));

