-- ==============================================================================
-- Phase 0 Security Hardening Migration (PENDING DEVELOPER APPROVAL)
-- Departemen Manajemen Bisnis ITS
-- ==============================================================================
-- Purpose:
--   1. Prevent public/anon exposure of quiz_question_options.is_correct and
--      quiz_questions.explanation via direct PostgREST queries.
--   2. Prevent public/anon read & forged write access to quiz_attempts and
--      quiz_attempt_responses.
--   3. Scope public read access on course_quizzes and quiz_questions to items
--      whose quiz, weekly topic, and parent course are ALL published.
--   4. Provide a safe public view (quiz_question_options_public) excluding
--      is_correct for client/anon reads if needed.
--
-- IMPORTANT:
--   - Do NOT execute blindly against production without reviewing alongside
--     existing production RLS policies on announcements, learning_materials,
--     material_views, and student_achievements (which are missing from repo
--     migrations).
--   - Requires SUPABASE_SERVICE_ROLE_KEY in server environment for
--     submitQuizAttempt() and getStudentQuiz() server actions.
-- ==============================================================================

-- 1. Harden course_quizzes SELECT policy to enforce parent course & topic publication
DROP POLICY IF EXISTS "Public can view published quizzes" ON public.course_quizzes;
CREATE POLICY "Public can view published quizzes"
  ON public.course_quizzes
  FOR SELECT
  TO public
  USING (
    public.is_admin()
    OR (
      is_published = true
      AND EXISTS (
        SELECT 1
        FROM public.course_weekly_topics wt
        JOIN public.courses c ON c.id = wt.course_id
        WHERE wt.id = course_quizzes.weekly_topic_id
          AND wt.is_published = true
          AND c.is_published = true
      )
    )
  );

-- 2. Harden quiz_questions SELECT policy (no longer USING (true))
DROP POLICY IF EXISTS "Public can view quiz questions" ON public.quiz_questions;
CREATE POLICY "Public can view published quiz questions"
  ON public.quiz_questions
  FOR SELECT
  TO public
  USING (
    public.is_admin()
    OR EXISTS (
      SELECT 1
      FROM public.course_quizzes q
      JOIN public.course_weekly_topics wt ON wt.id = q.weekly_topic_id
      JOIN public.courses c ON c.id = wt.course_id
      WHERE q.id = quiz_questions.quiz_id
        AND q.is_published = true
        AND wt.is_published = true
        AND c.is_published = true
    )
  );

-- 3. Lock down quiz_question_options so is_correct CANNOT be read by public/students
DROP POLICY IF EXISTS "Public can view quiz options" ON public.quiz_question_options;
DROP POLICY IF EXISTS "Admins can view quiz options" ON public.quiz_question_options;
CREATE POLICY "Admins can view quiz options"
  ON public.quiz_question_options
  FOR SELECT
  TO authenticated
  USING (public.is_admin());

-- Safe public view omitting is_correct (for non-admin/anon read access if ever queried directly)
CREATE OR REPLACE VIEW public.quiz_question_options_public AS
SELECT
  o.id,
  o.question_id,
  o.option_text,
  o.display_order
FROM public.quiz_question_options o
JOIN public.quiz_questions qq ON qq.id = o.question_id
JOIN public.course_quizzes q ON q.id = qq.quiz_id
JOIN public.course_weekly_topics wt ON wt.id = q.weekly_topic_id
JOIN public.courses c ON c.id = wt.course_id
WHERE q.is_published = true
  AND wt.is_published = true
  AND c.is_published = true;

GRANT SELECT ON public.quiz_question_options_public TO anon, authenticated;

-- 4. Lock down quiz_attempts (protect student PII, NRP, and prevent forged score inserts)
DROP POLICY IF EXISTS "Students and admins can view attempts" ON public.quiz_attempts;
DROP POLICY IF EXISTS "Anyone can insert attempts" ON public.quiz_attempts;
DROP POLICY IF EXISTS "Admins and attempt owners can view attempts" ON public.quiz_attempts;

CREATE POLICY "Admins and attempt owners can view attempts"
  ON public.quiz_attempts
  FOR SELECT
  TO authenticated
  USING (
    public.is_admin()
    OR (auth.uid() IS NOT NULL AND user_id = auth.uid())
  );

-- 5. Lock down quiz_attempt_responses (protect student answers & correctness)
DROP POLICY IF EXISTS "Students and admins can view responses" ON public.quiz_attempt_responses;
DROP POLICY IF EXISTS "Anyone can insert responses" ON public.quiz_attempt_responses;
DROP POLICY IF EXISTS "Admins and response owners can view responses" ON public.quiz_attempt_responses;

CREATE POLICY "Admins and response owners can view responses"
  ON public.quiz_attempt_responses
  FOR SELECT
  TO authenticated
  USING (
    public.is_admin()
    OR EXISTS (
      SELECT 1
      FROM public.quiz_attempts qa
      WHERE qa.id = quiz_attempt_responses.attempt_id
        AND qa.user_id = auth.uid()
    )
  );

