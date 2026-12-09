# Course Publication & Moderation Workflow (Phase 4)

## States (`learning_courses.publication_status`)
```mermaid
stateDiagram-v2
  [*] --> draft : Created by org learning_manager
  draft --> pending_review : Submitted for moderation (requires >= 1 video)
  pending_review --> published : Approved by platform_admin
  pending_review --> rejected : Rejected by platform_admin (with reason)
  rejected --> pending_review : Revised & resubmitted
  published --> archived : Archived by org learning_manager / admin
```

## Moderation Rules
- Database trigger `enforce_learning_course_publication_rules` prevents:
  - Unverified organizations from submitting or publishing courses.
  - Non-`platform_admin` users from self-approving a course directly to `published` or setting `rejected`.
- Platform Administrators moderate submissions at `/admin/learning`.

