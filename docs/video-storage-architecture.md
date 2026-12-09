# Video Storage Architecture (Phase 4)

## Design Principle
Large video files are **never** routed through Next.js Server Actions. Instead, `src/lib/learning/video-provider.ts` and `src/lib/actions/learning.ts` implement a provider-agnostic abstraction supporting three providers:

| Provider | Use Case | Upload Flow | Playback Flow |
|---|---|---|---|
| `youtube` | Unlisted/public YouTube lectures | URL validated & normalized via `extractYouTubeEmbedUrl` | `youtube-nocookie.com/embed/<id>` iframe |
| `supabase_storage` | Private org-hosted MP4/WebM (≤ 100 MB) | Client requests signed upload URL via `createVideoUploadSignedUrlAction`, then `PUT`s directly to Supabase Storage (`learning-videos` private bucket) | Enrolled student receives 1-hour signed playback URL in `getCoursePlayerData` |
| `external_url` | Institutional CDN / external MP4/WebM | Validated HTTPS URL stored in `video_source` | HTML5 `<video>` player with loading/error/retry states |

## Security Controls
- `learning-videos` bucket is **private** (`public = false`, max 100 MB, MIME `video/mp4`, `video/webm`).
- `learning-thumbnails` bucket is **public-read** (max 5 MB, MIME `image/jpeg`, `image/png`, `image/webp`), writable only by authorized `learning_manager`, `owner`, `administrator`, or `platform_admin`.
- Only enrolled students (checked via `learning_enrollments`) or `platform_admin` can read objects from `learning-videos`.

