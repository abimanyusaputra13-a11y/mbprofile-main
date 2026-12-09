# Recruitment Data Model (Phase 3)

## Overview
Phase 3 (`supabase/migrations/20261201000000_phase3_recruitment_hub.sql`) implements the Recruitment Hub entities linked to `public.organizations`, `public.organization_divisions`, and `auth.users`.

## Entity Relationship Diagram
```mermaid
erDiagram
  organizations ||--o{ recruitment_periods : "hosts"
  recruitment_periods ||--o{ recruitment_positions : "offers"
  recruitment_periods ||--o{ recruitment_requirements : "defines"
  recruitment_periods ||--o{ recruitment_questions : "asks"
  recruitment_periods ||--o{ recruitment_stages : "schedules"
  recruitment_stages ||--o{ recruitment_stage_assignments : "assigns"
  recruitment_periods ||--o{ applications : "receives"
  recruitment_positions ||--o{ applications : "targets"
  applications ||--o{ application_answers : "contains"
  applications ||--o{ application_documents : "attaches"
  applications ||--o{ application_stage_progress : "tracks"
  applications ||--o{ application_status_history : "audits"
  applications ||--o{ application_reviews : "evaluates"
```

## Core Entities
1. `public.recruitment_periods`: Period metadata, open/close timestamps, `allow_multiple_positions` toggle, `recruitment_status` (`draft` | `published` | `closed` | `archived`), `results_published_at`, FAQs. Enforces `verification_status = 'verified'` on publish via trigger `enforce_verified_org_for_recruitment`.
2. `public.recruitment_positions`: Position title, optional `division_id`, description, requirements, quota.
3. `public.recruitment_requirements`: Period-level eligibility rules.
4. `public.recruitment_questions`: Configurable form fields (`short_text`, `long_text`, `single_choice`, `multiple_choice`, `date`, `file_upload`).
5. `public.recruitment_stages` & `public.recruitment_stage_assignments`: Flexible, ordered selection stages and reviewer assignments.
6. `public.applications`, `public.application_answers`, `public.application_documents`: Private applicant records with unique active position constraint (`idx_applications_unique_position_applicant`) and private `recruitment-documents` storage bucket.
7. `public.application_stage_progress`: Per-stage progress, published schedules, and applicant-visible messages.
8. `public.application_status_history`: Append-only immutable history protected by trigger `prevent_status_history_mutation`.
9. `public.application_reviews`: Internal-only reviewer notes, scores, and recommendations (strictly excluded from applicant RLS and queries).
10. `public.notifications`: Deduplicated in-app notifications via unique `dedupe_key`.

