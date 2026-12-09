# Testing Guide — Kantin MB

## Automated Static & Build Checks
Run the full static verification suite:
```bash
npx tsc --noEmit
npm run lint
npm run build
```

## Existing Integration Scripts
Located in `scripts/`:
- `scripts/test_home_and_admin.mjs`
- `scripts/test_http_endpoints.mjs`
- `scripts/test_quiz_flow.mjs`
- `scripts/test_attachment_upload.mjs`

## End-to-End Manual QA Scenarios (Phases 0–4)
1. **New Student Journey:** Register at `/register` → confirm email → complete `/profile` → browse `/organisasi` → open `/organisasi/[slug]` → apply at `/rekrutmen/[id]/daftar` → track at `/dashboard/aplikasi/[applicationId]` → enroll at `/learning/[slug]` → watch & complete lessons at `/learning/[slug]/belajar` → verify progress at `/dashboard/pembelajaran`.
2. **Organization Owner Journey:** Submit org at `/organisasi/daftar` → Platform Admin approves at `/admin/organizations` → manage profile/members/divisions/activities at `/organization/[id]/dashboard` → create & publish recruitment at `/organization/[id]/recruitment` → review applicants & publish final results → create & submit course at `/organization/[id]/learning`.
3. **Platform Admin Journey:** Login at `/admin/login` → approve/reject orgs at `/admin/organizations` → moderate courses at `/admin/learning` → manage academic courses, quizzes, announcements, materials, achievements.
4. **Security & Isolation Checks:** Verify unauthenticated redirects on `/profile`, `/dashboard/*`, `/organization/*`, `/admin/*`; verify students cannot read `application_reviews` or other students' `applications`/`learning_progress`; verify unverified organizations cannot publish recruitments or courses.

