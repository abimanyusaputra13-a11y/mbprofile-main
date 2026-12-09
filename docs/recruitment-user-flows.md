# Recruitment User Flows (Phase 3)

## 1. Organization Recruitment Creation & Publishing
1. Authorized member (`recruitment.create`) opens `/organization/[organizationId]/recruitment`.
2. Uses the 6-step wizard (Basic Info → Schedule → Positions → Selection Stages → Form Questions → Review & Publish).
3. Only verified organizations can publish (`enforce_verified_org_for_recruitment` trigger + server check).

## 2. Student Discovery & Application Flow
```mermaid
sequenceDiagram
  actor Student
  participant UI as /rekrutmen/[id]/daftar
  participant RPC as submit_recruitment_application
  participant Storage as recruitment-documents
  Student->>UI: Select position, fill questions, upload private docs
  UI->>RPC: Atomic validation (deadline, open status, duplicate check)
  RPC-->>UI: applicationId + initial status_history + notification
  UI->>Storage: Upload private documents to userId/appId/
  UI-->>Student: Confirmation screen -> /dashboard/aplikasi/[applicationId]
```

## 3. Transparent Tracking & Review Flow
- Students monitor all applications and in-app notifications at `/dashboard/aplikasi` and `/dashboard/aplikasi/[applicationId]`.
- Organization reviewers inspect answers, open private documents via 120-second signed URLs, record internal-only notes in `application_reviews`, update stage schedules, and transition statuses via `transition_application_status` RPC.
- `recruitment.publish_results` role publishes final `accepted`/`rejected` outcomes and triggers deduplicated `final_result_announced` notifications.

