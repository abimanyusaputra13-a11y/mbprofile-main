# Recruitment Status Lifecycle (Phase 3)

## Period Statuses (`recruitment_periods.recruitment_status`)
- `draft` → Initial state; visible only to organization members.
- `published` → Visible in `/rekrutmen` when organization is `verified` and `published`. Accepts applications only between `registration_open_at` and `registration_close_at`.
- `closed` → Registration closed; no new applications accepted.
- `archived` → Removed from active directory.

## Application Statuses (`applications.current_status`)
- `draft` → Optional saved draft.
- `submitted` → Atomically created by `submit_recruitment_application` RPC.
- `in_review` → Under review by organization reviewers.
- `shortlisted` → Passed initial screening.
- `interview` → Scheduled for interview/assessment.
- `accepted` / `rejected` → Final decision states.
- `withdrawn` → Voluntarily withdrawn by the applicant.

Every status transition is recorded in `public.application_status_history` (append-only, protected by `prevent_status_history_mutation` trigger) with `previous_status`, `new_status`, `updated_by`, `public_explanation`, and `created_at`.

