import type { VideoProviderType } from '@/types/learning';
import { isSafeHttpOrRelativeUrl } from '@/lib/validation';

export const ALLOWED_VIDEO_MIME_TYPES = ['video/mp4', 'video/webm'] as const;
export const MAX_VIDEO_SIZE_BYTES = 100 * 1024 * 1024; // 100 MB direct upload limit

export interface ResolvedPlaybackSource {
  provider: VideoProviderType;
  playable: boolean;
  embedUrl?: string;
  streamUrl?: string;
  contentMarkdown?: string;
  error?: string;
}

/**
 * Extracts a safe YouTube embed URL from watch, short, or embed URLs.
 */
export function extractYouTubeEmbedUrl(rawUrl: string): string | null {
  try {
    const parsed = new URL(rawUrl.trim());
    const host = parsed.hostname.replace(/^www\./, '').toLowerCase();
    let videoId: string | null = null;

    if (host === 'youtu.be') {
      videoId = parsed.pathname.split('/').filter(Boolean)[0] || null;
    } else if (host === 'youtube.com' || host === 'm.youtube.com') {
      if (parsed.pathname === '/watch') {
        videoId = parsed.searchParams.get('v');
      } else if (parsed.pathname.startsWith('/embed/')) {
        videoId = parsed.pathname.split('/embed/')[1]?.split('/')[0] || null;
      } else if (parsed.pathname.startsWith('/shorts/')) {
        videoId = parsed.pathname.split('/shorts/')[1]?.split('/')[0] || null;
      }
    }

    if (!videoId || !/^[a-zA-Z0-9_-]{6,20}$/.test(videoId)) {
      return null;
    }

    return `https://www.youtube-nocookie.com/embed/${videoId}?rel=0`;
  } catch {
    return null;
  }
}

export function validateVideoSource(
  provider: VideoProviderType,
  source: string
): { valid: true; normalized: string } | { valid: false; error: string } {
  const trimmed = source.trim();
  if (provider === 'text') {
    return { valid: true, normalized: '' };
  }
  if (!trimmed) {
    return { valid: false, error: 'Sumber video wajib diisi.' };
  }

  if (provider === 'youtube') {
    const embed = extractYouTubeEmbedUrl(trimmed);
    if (!embed) {
      return { valid: false, error: 'URL YouTube tidak valid (contoh: https://www.youtube.com/watch?v=...).' };
    }
    return { valid: true, normalized: trimmed };
  }

  if (provider === 'external_url') {
    if (!isSafeHttpOrRelativeUrl(trimmed) || !/^https?:\/\//i.test(trimmed)) {
      return { valid: false, error: 'URL video eksternal harus menggunakan protokol http/https yang valid.' };
    }
    return { valid: true, normalized: trimmed };
  }

  // supabase_storage stores the bucket object path
  if (trimmed.includes('..')) {
    return { valid: false, error: 'Path penyimpanan video tidak valid.' };
  }
  return { valid: true, normalized: trimmed };
}

