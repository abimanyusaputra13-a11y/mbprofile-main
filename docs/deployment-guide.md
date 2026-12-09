# Deployment Guide (Vercel + Supabase) — Kantin MB

## Pre-Deployment Checklist
1. **Apply All Database Migrations:** Ensure Phases 0–4 SQL migrations (listed in `docs/environment-setup.md`) have been executed in your production Supabase project.
2. **Verify Storage Buckets:** Confirm these 5 buckets exist in Supabase Storage:
   - `organization-assets` (public)
   - `organization-verifications` (private)
   - `recruitment-documents` (private)
   - `learning-thumbnails` (public)
   - `learning-videos` (private)
3. **Configure Vercel Environment Variables:**
   - `NEXT_PUBLIC_SUPABASE_URL`
   - `NEXT_PUBLIC_SUPABASE_ANON_KEY`
   - `NEXT_PUBLIC_SITE_URL` (`https://<your-vercel-domain>`)
   - `SUPABASE_SERVICE_ROLE_KEY` (only if needed for admin tasks; mark as Server-Only / Sensitive)
4. **Configure Supabase Auth Redirects:**
   - Set **Site URL** to `https://<your-vercel-domain>`.
   - Add `https://<your-vercel-domain>/auth/callback` to **Redirect URLs**.
5. **Production Build Verification:**
   Run locally before deploying:
   ```bash
   npx tsc --noEmit
   npm run lint
   npm run build
   ```

## Vercel Build Settings
- **Framework Preset:** Next.js (`16.4.6`)
- **Build Command:** `npm run build`
- **Install Command:** `npm install`
- **Node.js Version:** 20.x or newer

