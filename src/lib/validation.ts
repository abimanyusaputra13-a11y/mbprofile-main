/**
 * Shared server-side input validation and sanitization helpers.
 */

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export const ALLOWED_DOCUMENT_MIME_TYPES = [
  'application/pdf',
  'application/msword',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'application/vnd.ms-excel',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  'image/png',
  'image/jpeg',
  'image/webp',
] as const;

export const ALLOWED_IMAGE_MIME_TYPES = [
  'image/png',
  'image/jpeg',
  'image/webp',
] as const;

export const MAX_UPLOAD_SIZE_BYTES = 25 * 1024 * 1024; // 25 MB
export const MAX_IMAGE_SIZE_BYTES = 10 * 1024 * 1024; // 10 MB

export function isValidUuid(value: unknown): value is string {
  return typeof value === 'string' && UUID_REGEX.test(value.trim());
}

/**
 * Validates that a redirect target is a safe internal relative path.
 * Blocks protocol-relative URLs (`//evil.com`), full external URLs, and backslashes.
 */
export function normalizeSafeRedirect(
  target: string | null | undefined,
  fallback = '/admin'
): string {
  if (!target || typeof target !== 'string') {
    return fallback;
  }

  const trimmed = target.trim();
  if (
    !trimmed.startsWith('/') ||
    trimmed.startsWith('//') ||
    trimmed.startsWith('/\\') ||
    trimmed.includes('://') ||
    /[\r\n\0]/.test(trimmed)
  ) {
    return fallback;
  }

  return trimmed;
}

/**
 * Validates that a URL is either a safe relative path or an http(s) URL.
 * Prevents javascript: and data: URI injection.
 */
export function isSafeHttpOrRelativeUrl(url: string): boolean {
  const trimmed = url.trim();
  if (!trimmed) return true;
  if (trimmed.startsWith('/') && !trimmed.startsWith('//')) {
    return !/[\r\n\0]/.test(trimmed);
  }
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

export function validateStringField(
  value: unknown,
  label: string,
  options: { required?: boolean; minLength?: number; maxLength?: number } = {}
): { valid: true; value: string } | { valid: false; error: string } {
  const { required = true, minLength = 1, maxLength = 500 } = options;
  const trimmed = typeof value === 'string' ? value.trim() : '';

  if (!trimmed) {
    if (required) {
      return { valid: false, error: `${label} wajib diisi.` };
    }
    return { valid: true, value: '' };
  }

  if (trimmed.length < minLength) {
    return { valid: false, error: `${label} minimal terdiri dari ${minLength} karakter.` };
  }

  if (trimmed.length > maxLength) {
    return { valid: false, error: `${label} maksimal terdiri dari ${maxLength} karakter.` };
  }

  return { valid: true, value: trimmed };
}

export function validateNumberRange(
  value: unknown,
  label: string,
  options: { min: number; max: number; integer?: boolean; required?: boolean }
): { valid: true; value: number | null } | { valid: false; error: string } {
  const { min, max, integer = false, required = false } = options;

  if (value === null || value === undefined || value === '') {
    if (required) {
      return { valid: false, error: `${label} wajib diisi.` };
    }
    return { valid: true, value: null };
  }

  const num = typeof value === 'number' ? value : Number(value);
  if (!Number.isFinite(num)) {
    return { valid: false, error: `${label} harus berupa angka yang valid.` };
  }

  if (integer && !Number.isInteger(num)) {
    return { valid: false, error: `${label} harus berupa bilangan bulat.` };
  }

  if (num < min || num > max) {
    return { valid: false, error: `${label} harus berada di antara ${min} dan ${max}.` };
  }

  return { valid: true, value: num };
}

export function validateFileUpload(
  file: File | null | undefined,
  options: {
    label?: string;
    allowedMimeTypes: readonly string[];
    maxSizeBytes: number;
    required?: boolean;
  }
): { valid: true; file: File | null } | { valid: false; error: string } {
  const { label = 'Berkas', allowedMimeTypes, maxSizeBytes, required = false } = options;

  if (!file || file.size === 0) {
    if (required) {
      return { valid: false, error: `${label} tidak boleh kosong.` };
    }
    return { valid: true, file: null };
  }

  if (file.size > maxSizeBytes) {
    const maxMb = Math.round(maxSizeBytes / (1024 * 1024));
    const currentMb = (file.size / (1024 * 1024)).toFixed(1);
    return {
      valid: false,
      error: `Ukuran ${label.toLowerCase()} (${currentMb} MB) melebihi batas maksimum ${maxMb} MB.`,
    };
  }

  if (!allowedMimeTypes.includes(file.type)) {
    return {
      valid: false,
      error: `Tipe ${label.toLowerCase()} (${file.type || 'tidak diketahui'}) tidak diizinkan.`,
    };
  }

  return { valid: true, file };
}

export function sanitizeStorageFilename(filename: string): string {
  const base = filename.split(/[/\\]/).pop() || 'file';
  const cleaned = base.replace(/[^a-zA-Z0-9._-]/g, '_').replace(/\.{2,}/g, '.');
  return cleaned || 'file';
}

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function validateEmail(
  value: unknown,
  label = 'Email'
): { valid: true; value: string } | { valid: false; error: string } {
  const str = validateStringField(value, label, { maxLength: 254 });
  if (!str.valid) return str;
  const normalized = str.value.toLowerCase();
  if (!EMAIL_REGEX.test(normalized)) {
    return { valid: false, error: `Format ${label.toLowerCase()} tidak valid.` };
  }
  return { valid: true, value: normalized };
}

export function validatePasswordStrength(
  value: unknown,
  label = 'Kata sandi'
): { valid: true; value: string } | { valid: false; error: string } {
  if (typeof value !== 'string' || value.length === 0) {
    return { valid: false, error: `${label} wajib diisi.` };
  }
  if (value.length < 8) {
    return { valid: false, error: `${label} minimal terdiri dari 8 karakter.` };
  }
  if (value.length > 128) {
    return { valid: false, error: `${label} maksimal terdiri dari 128 karakter.` };
  }
  if (!/[A-Za-z]/.test(value) || !/\d/.test(value)) {
    return { valid: false, error: `${label} harus mengandung minimal 1 huruf dan 1 angka.` };
  }
  return { valid: true, value };
}

