-- ==============================================================================
-- Phase 3 Addendum: Demo Transparency Flag for Simulated Recruitments
-- ==============================================================================

ALTER TABLE public.recruitment_periods
  ADD COLUMN IF NOT EXISTS is_demo BOOLEAN NOT NULL DEFAULT FALSE;

CREATE INDEX IF NOT EXISTS idx_recruitment_periods_is_demo
  ON public.recruitment_periods (is_demo);

